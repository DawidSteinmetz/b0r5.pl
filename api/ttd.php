<?php
// TRANSPORT GALAKTYCZNY (wątek „OPEN TTD”): mechaniki z OpenTTD i Patriciana, oparte o mapę galaktyki.
// Wspólne dla gry właściwej i instancji — czas wyłącznie z czas_teraz(), bez warunków „jeśli instancja”.
//
// Etap 1:
//  • ttd_mapa         GET (także gość)  — legalne PKB planet i jego struktura według kategorii towarów
//                                         (publiczny_rynek: produkcja × cena lokalna); na mapie wykresy kołowe.
//  • ttd_statki       GET               — statki firm, w których gracz jest właścicielem albo menedżerem.
//  • ttd_trasy        GET               — trasy tych firm.
//  • ttd_trasa_zapisz POST              — nowa albo zmieniona trasa (planeta A → B, towar, statek, ilość, opłata).
//  • ttd_trasa_usun   POST
//  • ttd_firmy, ttd_firma_zaloz, ttd_kredyt, ttd_statek_kup — firma przewozowa z kredytem i zakup statków w stoczniach.
// Etap 2 (niżej): kursy tras w czasie świata (ttd_rozlicz), rynek z zapasami, utrzymanie floty i odsetki, ttd_trasa_status.

declare(strict_types=1);

require_once __DIR__ . '/ttd_swiat.php'; // flota świata: limit statków, stocznie, budżety NPC, kapitanowie-armatorzy
require_once __DIR__ . '/ttd_piraci.php'; // napady piratów przy wyjściu z nadprzestrzeni, ochrona kontrwywiadowcza
require_once __DIR__ . '/ttd_magazyny.php'; // magazyny firm: towar czeka na lepszą cenę zamiast sprzedaży ze stratą
require_once __DIR__ . '/ttd_dzialka.php'; // działka dokładane do statków przeciw piratom
require_once __DIR__ . '/ttd_polisy.php'; // uszkodzenia po abordażu, polisy na ładunek i statek
require_once __DIR__ . '/ttd_przemyt.php'; // czarny rynek: przesyłki w skrytkach, kontrole celne, reputacja
if (is_file(__DIR__ . '/statki_mg.php')) require_once __DIR__ . '/statki_mg.php'; // panel MG: okręty wojskowe na mapie

const TTD_ROLE_ZARZADU = ['wlasciciel', 'menedzer'];

function ttd_dostepna(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT 1 FROM ttd_trasy LIMIT 0'); $jest = true; } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// PKB planet według kategorii towarów (kr na dobę). Tylko planety jawne dla gościa (publ_rynek pomija resztę).
function ttd_pkb_planet(): array
{
    // Rynek ponad tysiąca planet liczy się ok. 0,35 s, a wynik jest jawny i ten sam dla każdego — pamięć na TTD_PKB_PAMIEC_S.
    $plik = __DIR__ . '/dane/pamiec_ttd_pkb_' . preg_replace('/[^a-z0-9_]/i', '', instancja_kod() ?? 'gra') . '.json';
    $t = @filemtime($plik);
    if ($t !== false && time() - $t < TTD_PKB_PAMIEC_S && is_array($z = json_decode((string) @file_get_contents($plik), true))) return $z;
    $w = ttd_pkb_planet_licz();
    $tmp = $plik . '.' . getmypid() . '.tmp';
    if (@file_put_contents($tmp, json_encode($w, JSON_UNESCAPED_UNICODE)) !== false) @rename($tmp, $plik);
    return $w;
}
const TTD_PKB_PAMIEC_S = 60;

function ttd_pkb_planet_licz(): array
{
    $w = [];
    foreach (publ_rynek() as $r) {
        if ($r['wartosc_pkb_doba'] <= 0) continue;
        $k = mb_strtolower($r['planeta']);
        $w[$k] ??= ['planeta' => $r['planeta'], 'doba_kr' => 0.0, 'kategorie' => [], 'szacunek' => false];
        $w[$k]['doba_kr'] += $r['wartosc_pkb_doba'];
        $kat = (string) ($r['kategoria'] ?: 'inne');
        $w[$k]['kategorie'][$kat] = ($w[$k]['kategorie'][$kat] ?? 0) + $r['wartosc_pkb_doba'];
        $w[$k]['szacunek'] = $w[$k]['szacunek'] || $r['szacunek'];
    }
    foreach ($w as &$p) {
        arsort($p['kategorie']);
        // rozwój od dostaw (0,05 = +5%) i PKB bez niego — skala baniek na mapie liczy się od bazowego
        $p['rozwoj'] = ttd_rozwoj($p['planeta']);
        $p['baza_kr'] = round($p['doba_kr'] / (1 + $p['rozwoj']));
        $p['doba_kr'] = round($p['doba_kr']);
        $p['kategorie'] = array_map('round', $p['kategorie']);
    }
    unset($p);
    $w = array_values($w);
    usort($w, fn($a, $b) => $b['doba_kr'] <=> $a['doba_kr']);
    return $w;
}

// Firmy, którymi gracz zarządza (MG — wszystkie).
function ttd_moje_firmy(array $u): array
{
    $mg = ($u['rola'] ?? '') === 'mg';
    $w = [];
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        if ($mg && firma_npc($f) && empty($f['dane']['flota'])) continue; // spółki NPC nie mają transportu do prowadzenia
        if ($mg || in_array(firma_rola($f, (string) $u['id']), TTD_ROLE_ZARZADU, true)) $w[(string) $f['id']] = $f;
    }
    return $w;
}

function ttd_planeta(string $nazwa, array $u): array
{
    $q = polaczenie_bazy()->prepare('SELECT id, nazwa, x, y FROM mapa_planety WHERE nazwa = ? LIMIT 1');
    $q->execute([trim($nazwa)]);
    $p = $q->fetch(PDO::FETCH_ASSOC);
    if (!$p || !mapa_planeta_widoczna((int) $p['id'], $u)) blad('Nie ma takiej planety na twojej mapie: ' . $nazwa, 404);
    return $p;
}

function ttd_trasy_firm(array $firmy): array
{
    if (!$firmy || !ttd_dostepna()) return [];
    $ids = array_keys($firmy);
    $powrot = ttd_kol_powrot();
    $q = polaczenie_bazy()->prepare('SELECT t.*, pa.nazwa AS a_nazwa, pa.x AS ax, pa.y AS ay, pb.nazwa AS b_nazwa, pb.x AS bx, pb.y AS by_,
            g.nazwa AS towar_nazwa' . ($powrot ? ', gp.nazwa AS p_towar_nazwa' : '') . '
        FROM ttd_trasy t JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b
        LEFT JOIN gosp_towary g ON g.kod = t.towar' . ($powrot ? ' LEFT JOIN gosp_towary gp ON gp.kod = t.p_towar' : '') . '
        WHERE t.firma_id IN (' . implode(',', array_fill(0, count($ids), '?')) . ') ORDER BY t.id');
    $q->execute($ids);
    $tydzien = ttd_wyniki_tygodnia($ids);
    $wiersze = $q->fetchAll(PDO::FETCH_ASSOC);
    $napady = ttd_piraci_trasy(array_column($wiersze, 'id')); // ostatnie ultimatum piratów każdej trasy
    $w = [];
    foreach ($wiersze as $r) {
        $f = $firmy[$r['firma_id']] ?? null;
        $statek = null;
        foreach ($f['dane']['flota'] ?? [] as $s) if ((string) ($s['id'] ?? '') === $r['statek_id']) $statek = $s;
        $w[] = ['id' => (int) $r['id'], 'firma_id' => $r['firma_id'], 'firma' => $f['nazwa'] ?? '?', 'statek_id' => $r['statek_id'],
            'statek' => $statek['nazwa'] ?? '(statek usunięty z floty)', 'a' => $r['a_nazwa'], 'b' => $r['b_nazwa'],
            'ax' => (float) $r['ax'], 'ay' => (float) $r['ay'], 'bx' => (float) $r['bx'], 'by' => (float) $r['by_'],
            'towar' => $r['towar'], 'towar_nazwa' => $r['towar_nazwa'] ?? $r['towar'], 'ilosc_t' => (float) $r['ilosc_t'],
            'oplata_kr_t' => (float) $r['oplata_kr_t'], 'status' => $r['status'],
            'tryb' => $r['tryb'] ?? 'handel', 'z_zakladu' => !empty($r['z_zakladu']), 'start_s' => isset($r['start_s']) ? (int) $r['start_s'] : null,
            'obieg_s' => (int) ($r['obieg_s'] ?? 0), 'lot_s' => (int) ($r['lot_s'] ?? 0), 'ladunek_s' => (int) ($r['ladunek_s'] ?? 0) ?: TTD_LADUNEK_S,
            'rozladunek_s' => (int) ($r['rozladunek_s'] ?? 0) ?: ((int) ($r['ladunek_s'] ?? 0) ?: TTD_LADUNEK_S),
            'port_a' => ttd_port_jakosc((string) $r['a_nazwa']), 'port_b' => ttd_port_jakosc((string) $r['b_nazwa']),
            'zatrzymaj_po' => $r['zatrzymaj_po'] ?? null, 'czeka_blokada' => ttd_czeka_blokada($r),
            'przesylka' => $r['przesylka'] ?? null, 'p_przesylka' => $r['p_przesylka'] ?? null, // migracja 186: w skrytkach poza manifestem
            'magazyn_strata' => !empty($r['magazyn_strata']), // migracja 185: zamiast sprzedaży ze stratą towar do magazynu firmy
            'nastepna' => ttd_nastepna($r), // zaplanowana zmiana trasy (migracja 175)
            // ładunek powrotny B → A (migracja 121); null — statek wraca pusty. noga: 1 — kurs A → B rozliczony, trwa powrót z ładunkiem
            'powrot' => ttd_powrot($r) ? ['towar' => $r['p_towar'], 'towar_nazwa' => $r['p_towar_nazwa'] ?? $r['p_towar'], 'ilosc_t' => (float) $r['p_ilosc_t'],
                'tryb' => $r['p_tryb'], 'z_zakladu' => !empty($r['p_z_zakladu']), 'oplata_kr_t' => (float) $r['p_oplata_kr_t'], 'ladunek_s' => (int) $r['p_ladunek_s'] ?: TTD_LADUNEK_S,
                'rozladunek_s' => (int) $r['p_rozladunek_s'] ?: TTD_LADUNEK_S] : null,
            'noga' => (int) ($r['noga'] ?? 0), 'tydzien' => $tydzien[(int) $r['id']] ?? null,
            'kursow' => (int) ($r['kursow'] ?? 0), 'przychod' => (int) ($r['przychod'] ?? 0), 'koszt' => (int) ($r['koszt'] ?? 0),
            'ostatni_kurs_s' => isset($r['ostatni_kurs_s']) ? (int) $r['ostatni_kurs_s'] : null, 'komunikat' => $r['komunikat'] ?? null,
            'ostatnie' => ttd_ostatnie_kursy((int) $r['id']),
            // dolot do portu załadunku (migracja 107) i kapitan — do opisu, gdzie jest statek i kto go prowadzi
            'dolot_z' => $r['dolot_z'] ?? null, 'dolot_od_s' => isset($r['dolot_od_s']) ? (int) $r['dolot_od_s'] : null,
            'dolot_x' => null, 'dolot_y' => null,
            'kapitan' => ttd_kapitan_opis((string) $r['firma_id'], (string) $r['statek_id']),
            // piraci (migracja 183): ocena zagrożenia nóg, ochrona kontrwywiadowcza i ostatni napad (trwa — czeka na rozkaz)
            'piraci' => ttd_piraci_ocena($r, $statek), 'napad' => $napady[(int) $r['id']] ?? null];
        $i = count($w) - 1;
        if (!empty($r['dolot_z'])) {
            $qd = polaczenie_bazy()->prepare('SELECT x, y FROM mapa_planety WHERE nazwa = ? LIMIT 1');
            $qd->execute([$r['dolot_z']]);
            if ($p = $qd->fetch(PDO::FETCH_ASSOC)) { $w[$i]['dolot_x'] = (float) $p['x']; $w[$i]['dolot_y'] = (float) $p['y']; }
        }
    }
    return $w;
}

// Wynik każdej trasy z ostatnich 7 dni świata: kursy (rozładunki), wynik (przychód − zakup), wynik ostatniej doby
// i chwila pierwszego rozładunku w tym oknie — do średniej na dobę.
function ttd_wyniki_tygodnia(array $firmy): array
{
    if (!$firmy || !ttd_etap2()) return [];
    $teraz = czas_teraz();
    $q = polaczenie_bazy()->prepare('SELECT k.trasa_id, COUNT(*) AS kursy, SUM(k.przychod - k.koszt) AS wynik, MIN(k.koniec_s) AS od_s,
            SUM(CASE WHEN k.koniec_s >= ? THEN k.przychod - k.koszt ELSE 0 END) AS doba
        FROM ttd_kursy k JOIN ttd_trasy t ON t.id = k.trasa_id
        WHERE k.koniec_s >= ? AND t.firma_id IN (' . implode(',', array_fill(0, count($firmy), '?')) . ') GROUP BY k.trasa_id');
    $q->execute([$teraz - 86400, $teraz - 7 * 86400, ...$firmy]);
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $w[(int) $r['trasa_id']] = ['kursy' => (int) $r['kursy'], 'wynik' => (int) $r['wynik'], 'doba' => (int) $r['doba'], 'od_s' => (int) $r['od_s']];
    }
    return $w;
}

// Ładunek jednego kierunku trasy: towar, kategorie i ładowność statku, opłata frachtu, limity unikatów
// ($aktywna — także ranga kapitana). Zwraca [towar, ilość, tryb, opłata]; błąd kończy żądanie.
function ttd_ladunek_z_wejscia(array $w, string $fid, array $statek, bool $aktywna, string $opis = ''): array
{
    $towar = (string) ($w['towar'] ?? '');
    $q = polaczenie_bazy()->prepare('SELECT kategoria FROM gosp_towary WHERE kod = ?');
    $q->execute([$towar]);
    $kategoria = $q->fetchColumn();
    if ($kategoria === false) blad($opis . 'Nieznany towar.');
    $kategorieStatku = ttd_kategorie_statku($statek);
    if ($kategorieStatku !== null && !in_array($kategoria, $kategorieStatku, true)) blad($opis . 'Ten statek nie wozi takiego ładunku.');
    $ilosc = round((float) ($w['ilosc_t'] ?? 0), 1);
    if (towar_jednostka($towar) === 'szt' && $ilosc != floor($ilosc)) blad($opis . 'Śmigacze przewozi się w całych sztukach.');
    $ladownosc = (float) ($statek['ladownosc'] ?? 0);
    if ($ilosc <= 0) blad($opis . 'Podaj ilość ładunku w tonach.');
    if ($ladownosc > 0 && $ilosc > $ladownosc) blad("{$opis}Statek zabierze najwyżej {$ladownosc} t.");
    $powod = ttd_sprawdz_przewoz($fid, (string) $statek['id'], $towar, $ilosc, $aktywna);
    if ($powod !== null) blad($opis . $powod);
    $oplata = round(max(0, (float) ($w['oplata_kr_t'] ?? 0)), 2);
    $tryb = in_array($w['tryb'] ?? '', ['fracht', 'zaklad', 'kontrakt'], true) ? $w['tryb'] : 'handel';
    if ($tryb === 'zaklad' && !ttd_kol_zaklad()) blad($opis . 'Brak aktualizacji SQL/096 (dostawa do własnego zakładu).');
    if ($tryb === 'kontrakt' && !ttd_kol_kontrakt()) blad($opis . 'Brak aktualizacji SQL/102 (kontrakty Imperialne).');
    if ($tryb === 'fracht' && $oplata <= 0) blad($opis . 'Fracht: podaj opłatę tranzytową w kr/t.');
    return [$towar, $ilosc, $tryb, $oplata];
}

function obsluz_ttd(string $akcja, bool $post): void
{
    if (!str_starts_with($akcja, 'ttd_')) return;
    if ($post) ttd_statki_pamiec_zapomnij(); // polecenie może zmienić trasę albo flotę: mapa od razu z nowymi statkami
    obsluz_ttd_firmy($akcja, $post);
    obsluz_ttd_kapitanowie($akcja, $post);
    obsluz_ttd_swiat($akcja, $post);
    obsluz_ttd_piraci($akcja, $post);
    obsluz_ttd_magazyny($akcja, $post);
    obsluz_ttd_polisy($akcja, $post);
    obsluz_ttd_dzialka($akcja, $post);
    obsluz_ttd_przemyt($akcja, $post);
    if (function_exists('obsluz_okrety_mg')) obsluz_okrety_mg($akcja, $post);
    obsluz_ttd_mg($akcja, $post);
    switch ($akcja) {
        case 'ttd_mapa':
            pomiar('ttd_wstep');
            ttd_rozlicz_odczyt();
            pomiar('mapa_rozlicz'); // diagnostyka 21|12|16: etapy ttd_mapa
            // Salda firm gracza: otwarte panele (Firma, Moja firma) odświeżają rachunek zaraz po rozliczeniu kursu.
            $salda = [];
            $ja = ja();
            if ($ja) {
                $ids = array_map('strval', array_keys(ttd_moje_firmy($ja)));
                $konta = bank_konta(array_map(fn($fid) => 'f:' . $fid, $ids));
                foreach ($ids as $fid) $salda[$fid] = $konta['f:' . $fid]['saldo'] ?? 0;
            }
            // bez_planet: częste odświeżanie ruchu statków nie potrzebuje gospodarki ponad tysiąca planet.
            pomiar('mapa_salda');
            $planety = empty($_GET['bez_planet']) ? ['planety' => ttd_pkb_planet()] : [];
            pomiar('mapa_pkb');
            $statki = ttd_statki_widoczne($ja);
            pomiar('mapa_statki');
            $napady = ttd_piraci_mapa();
            pomiar('mapa_napady');
            odpowiedz($planety + ['statki' => $statki, 'salda' => (object) $salda, 'napady' => $napady, 'czas' => czas_teraz()]);

        case 'ttd_spolki': // jawna lista spółek giełdy (także dla gościa)
            gielda_dogon();
            try { firmy_npc_uzgodnij(); } catch (Throwable $e) { dziennik_bledow('firmy_npc_uzgodnij: ' . $e->getMessage()); }
            odpowiedz(['spolki' => firmy_npc_lista()]);

        case 'ttd_ranking':
            $u = wymagaj_logowania();
            ttd_rozlicz_odczyt();
            odpowiedz(ttd_ranking($u));

        case 'ttd_trasa_status':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (!ttd_etap2()) blad('Brak aktualizacji SQL etapu 2 (kursy tras).');
            ttd_rozlicz_odczyt();
            $id = (int) (wejscie()['id'] ?? 0);
            $firmy = ttd_moje_firmy($u);
            $q = polaczenie_bazy()->prepare('SELECT * FROM ttd_trasy WHERE id = ?');
            $q->execute([$id]);
            $tr = $q->fetch(PDO::FETCH_ASSOC) ?: [];
            if (!isset($firmy[(string) ($tr['firma_id'] ?? '')])) blad('Nie ma takiej trasy w twoich firmach.', 404);
            if ((wejscie()['status'] ?? '') === 'aktywna') {
                // Unikaty (migracja 106): limit ładunku na kurs i doświadczony kapitan — sprawdzane przy uruchomieniu.
                $powod = ttd_sprawdz_przewoz((string) $tr['firma_id'], (string) $tr['statek_id'], (string) $tr['towar'], (float) $tr['ilosc_t'], true);
                if ($powod === null && ttd_powrot($tr)) $powod = ttd_sprawdz_przewoz((string) $tr['firma_id'], (string) $tr['statek_id'], (string) $tr['p_towar'], (float) $tr['p_ilosc_t'], true);
                if ($powod === null && ttd_polityka()) {
                    $tp = ttd_trasa_pelna($id);
                    $powod = pol_odmowa_trasy((string) $tr['firma_id'], array_map(fn($x) => [(string) $x['a_nazwa'], (string) $x['b_nazwa'], (string) $x['towar']], ttd_powrot($tp) ? [$tp, ttd_noga($tp, 1)] : [$tp]));
                }
                if ($powod !== null) blad($powod);
                ttd_uruchom($id);
            } else ttd_zatrzymaj($id);
            odpowiedz(['ok' => true, 'trasy' => ttd_trasy_firm($firmy)]);

        case 'ttd_statki':
            $u = wymagaj_logowania();
            $statki = [];
            foreach (ttd_moje_firmy($u) as $f) {
                foreach ($f['dane']['flota'] ?? [] as $s) {
                    $statki[] = ['firma_id' => (string) $f['id'], 'firma' => $f['nazwa'], 'id' => (string) ($s['id'] ?? ''),
                        'nazwa' => (string) ($s['nazwa'] ?? 'Statek'), 'klasa' => ttd_klasy()[$s['klasa'] ?? '']['nazwa'] ?? null,
                        'ladownosc_t' => (float) ($s['ladownosc'] ?? 0), 'stan' => (string) ($s['stan'] ?? ''),
                        'hipernaped' => (float) ($s['hipernaped'] ?? 2), 'kategorie' => ttd_kategorie_statku($s), 'planeta' => $s['planeta'] ?? null,
                        'utrzymanie_kr_doba' => (ttd_najety((string) ($s['id'] ?? ''))['stawka'] ?? ttd_utrzymanie_statku($s)) + ttd_piraci_ochrona_kr($s),
                        // ranga kapitana dla wymagań przewozu unikatów (Pilotaż kosmiczny albo Astronawigacja; null — bez kapitana)
                        'kapitan_ranga' => ttd_ranga_przewozu((string) $f['id'], (string) ($s['id'] ?? '')),
                        'kapitan' => ttd_kapitan_opis((string) $f['id'], (string) ($s['id'] ?? ''))];
                }
            }
            odpowiedz(['statki' => $statki]);

        case 'ttd_podglad':
            // Podgląd firmy (telefon): rachunek, kredyt, wynik kursów z ostatniej doby i tygodnia świata, stałe koszty na dobę,
            // flota i trasy (stan statków liczy przeglądarka z cyklu trasy).
            $u = wymagaj_logowania();
            ttd_rozlicz_odczyt();
            $firmy = ttd_moje_firmy($u);
            $teraz = czas_teraz();
            $wyniki = [];
            if ($firmy && ttd_etap2()) {
                $q = polaczenie_bazy()->prepare('SELECT t.firma_id,
                        COALESCE(SUM(CASE WHEN k.koniec_s >= ? THEN k.przychod - k.koszt ELSE 0 END), 0) AS doba,
                        COALESCE(SUM(k.przychod - k.koszt), 0) AS tydzien, COUNT(*) AS kursy
                    FROM ttd_kursy k JOIN ttd_trasy t ON t.id = k.trasa_id
                    WHERE k.koniec_s >= ? AND t.firma_id IN (' . implode(',', array_fill(0, count($firmy), '?')) . ') GROUP BY t.firma_id');
                $q->execute([$teraz - 86400, $teraz - 7 * 86400, ...array_keys($firmy)]);
                foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $wyniki[(string) $r['firma_id']] = ['doba' => (int) $r['doba'], 'tydzien' => (int) $r['tydzien'], 'kursy_tydzien' => (int) $r['kursy']];
            }
            $stan = ttd_firmy_stan($u);
            foreach ($stan as &$f) {
                $f['wynik'] = $wyniki[$f['id']] ?? ['doba' => 0, 'tydzien' => 0, 'kursy_tydzien' => 0];
                $f['koszty_doba'] = isset($firmy[$f['id']]) ? (int) round(ttd_koszty_doby($firmy[$f['id']])['razem']) : 0;
            }
            unset($f);
            odpowiedz(['firmy' => $stan, 'trasy' => ttd_trasy_firm($firmy), 'teraz' => $teraz]);

        case 'ttd_finanse':
            // Finanse firmy w okresach świata (jak okno finansów w OpenTTD): tygodnie (12) albo doby (14), ostatni okres trwa.
            //   przychod, zakupy, kursy — z rozliczonych kursów (ttd_kursy, chwila rozładunku);
            //   flota (utrzymanie + pensje kapitanów), odsetki, inwestycje (statki, zaliczki kapitanów) — z wpisów banku firmy;
            //   wynik = przychod − zakupy − flota − odsetki (bez inwestycji); trasy — wynik każdej trasy w całym zakresie.
            $u = wymagaj_logowania();
            ttd_rozlicz_odczyt();
            $fid = (string) ($_GET['firma_id'] ?? '');
            $firma = ttd_moje_firmy($u)[$fid] ?? null;
            if (!$firma) blad('Nie zarządzasz tą firmą.', 403);
            $dlugosc = ($_GET['okres'] ?? '') === 'doba' ? 86400 : 7 * 86400;
            $ile = $dlugosc === 86400 ? 14 : 12;
            $teraz = czas_teraz();
            $koniec = (intdiv($teraz, $dlugosc) + 1) * $dlugosc;
            $od = $koniec - $ile * $dlugosc;
            $okresy = [];
            for ($i = 0; $i < $ile; $i++) $okresy[] = ['od' => $od + $i * $dlugosc, 'do' => $od + ($i + 1) * $dlugosc,
                'przychod' => 0, 'zakupy' => 0, 'flota' => 0, 'odsetki' => 0, 'inwestycje' => 0, 'kursy' => 0];
            $trasyWynik = [];
            if (ttd_etap2()) {
                $q = polaczenie_bazy()->prepare('SELECT k.trasa_id, k.koniec_s, k.przychod, k.koszt, pa.nazwa AS a, pb.nazwa AS b
                    FROM ttd_kursy k JOIN ttd_trasy t ON t.id = k.trasa_id JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b
                    WHERE t.firma_id = ? AND k.koniec_s >= ? AND k.koniec_s < ?');
                $q->execute([$fid, $od, $koniec]);
                foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
                    $i = intdiv((int) $r['koniec_s'] - $od, $dlugosc);
                    $okresy[$i]['przychod'] += (int) $r['przychod'];
                    $okresy[$i]['zakupy'] += (int) $r['koszt'];
                    $okresy[$i]['kursy']++;
                    $tw = &$trasyWynik[(int) $r['trasa_id']];
                    $tw ??= ['id' => (int) $r['trasa_id'], 'a' => $r['a'], 'b' => $r['b'], 'kursy' => 0, 'wynik' => 0];
                    $tw['kursy']++;
                    $tw['wynik'] += (int) $r['przychod'] - (int) $r['koszt'];
                    unset($tw);
                }
            }
            foreach (ttd_magazyny_finanse($fid, $od, $koniec) as [$t, $kwota, $koszt]) {
                $i = intdiv($t - $od, $dlugosc);
                $okresy[$i]['przychod'] += $kwota;
                $okresy[$i]['zakupy'] += $koszt;
            }
            $klucz = 'f:' . $fid;
            // Po otwarciu księgi sumy liczy baza, przedtem przeglądamy wpisy dawnego banku.
            if (bank_ksiega()) foreach (ksiega_wydatki_firmy($klucz, $od, $koniec, $dlugosc) as [$i, $grupa, $kwota]) $okresy[$i][$grupa] += $kwota;
            else foreach (wczytaj('bank', bank_pusty())['transakcje'] ?? [] as $x) {
                if (($x['od'] ?? null) !== $klucz || ($x['typ'] ?? '') !== 'wyplata') continue;
                $t = strtotime((string) ($x['czas'] ?? ''));
                if (!$t || $t < $od || $t >= $koniec) continue;
                $i = intdiv($t - $od, $dlugosc);
                $komu = (string) ($x['do_nazwa'] ?? '');
                $tytul = (string) ($x['tytul'] ?? '');
                $kwota = (int) ($x['kwota'] ?? 0);
                if ($komu === 'Doki i załogi' || $komu === 'Kapitanowie' || $komu === 'Magazyny') $okresy[$i]['flota'] += $kwota;
                elseif ($komu === 'Bank Galaktyczny' && str_starts_with($tytul, 'Odsetki')) $okresy[$i]['odsetki'] += $kwota;
                elseif (str_starts_with($komu, 'Stocznia ') || $komu === 'Budowa magazynów' || $komu === 'Warsztat poza rejestrem' || str_starts_with($tytul, 'Zaliczka dla kapitana')) $okresy[$i]['inwestycje'] += $kwota;
            }
            foreach ($okresy as &$o) $o['wynik'] = $o['przychod'] - $o['zakupy'] - $o['flota'] - $o['odsetki'];
            unset($o);
            $trasyWynik = array_values($trasyWynik);
            usort($trasyWynik, fn($a, $b) => $b['wynik'] <=> $a['wynik']);
            $konto = bank_konta([$klucz])[$klucz] ?? null;
            odpowiedz(['firma' => $firma['nazwa'], 'okres' => $dlugosc === 86400 ? 'doba' : 'tydzien', 'okresy' => $okresy,
                'trasy' => $trasyWynik, 'saldo' => $konto['saldo'] ?? 0, 'kredyt' => ttd_kredyt_stan($firma, $konto ?? []), 'zalegle' => $konto['zalegle'] ?? 0, 'teraz' => $teraz]);

        case 'ttd_trasa_zatrzymaj':
            // „Zatrzymaj statek po…”: po: rozladunek (stoi na B), powrot (wraca pusty i stoi na A), '' — odwołanie polecenia.
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (!ttd_kol_zatrzymaj()) blad('Brak aktualizacji SQL: zatrzymanie statku (SQL/016).');
            ttd_rozlicz();
            $id = (int) (wejscie()['id'] ?? 0);
            $po = (string) (wejscie()['po'] ?? '');
            if (!in_array($po, ['', 'rozladunek', 'powrot'], true)) blad('Nieznane polecenie.');
            $firmy = ttd_moje_firmy($u);
            $t = ttd_trasa_pelna($id);
            if (!$t || !isset($firmy[(string) $t['firma_id']])) blad('Nie ma takiej trasy w twoich firmach.', 404);
            if ($t['status'] !== 'aktywna' || $t['start_s'] === null) blad('Trasa nie działa — statek już stoi.');
            // Jedno polecenie naraz: odwołanie albo zatrzymanie zastępuje zaplanowaną zmianę trasy.
            if (ttd_nastepna($t)) {
                polaczenie_bazy()->prepare('UPDATE ttd_trasy SET nastepna = NULL, nastepna_od_s = NULL WHERE id = ?')->execute([$id]);
                if ($po === '') odpowiedz(['ok' => true, 'trasy' => ttd_trasy_firm($firmy)]);
            }
            if (ttd_czeka_blokada($t)) blad('Statek czeka na koniec blokady planety — możesz tylko wstrzymać trasę.');
            if (($t['zatrzymaj_po'] ?? null) === 'zaplata') blad('Statek stoi na ' . ttd_noga($t, (int) ($t['noga'] ?? 0))['b_nazwa'] . ' z ładunkiem i czeka na zapłatę — obniż opłatę w edycji trasy albo wstrzymaj trasę.');
            $db = polaczenie_bazy();
            if ($po === '') {
                if (($t['zatrzymaj_po'] ?? null) === 'na_a') blad('Statek już wraca na ' . $t['a_nazwa'] . ' po ostatnim kursie — uruchom trasę ponownie po przylocie.');
                $db->prepare('UPDATE ttd_trasy SET zatrzymaj_po = NULL, zatrzymaj_od_s = NULL WHERE id = ?')->execute([$id]);
            } elseif ($po === 'powrot' && czas_teraz() < (int) $t['start_s']) {
                // Statek już leci na A (powrót po rozładunku albo dolot): stanie od razu po przylocie.
                $kolDolot = ttd_kol_dolot() && $t['dolot_z'] === null && $t['ostatni_kurs_s'] !== null
                    ? ', dolot_z = ' . $db->quote((string) $t['b_nazwa']) . ', dolot_od_s = ' . (int) $t['ostatni_kurs_s'] : '';
                $db->prepare("UPDATE ttd_trasy SET zatrzymaj_po = 'na_a', zatrzymaj_od_s = NULL{$kolDolot} WHERE id = ?")->execute([$id]);
            } else {
                $db->prepare('UPDATE ttd_trasy SET zatrzymaj_po = ?, zatrzymaj_od_s = ? WHERE id = ?')->execute([$po, czas_teraz(), $id]);
            }
            odpowiedz(['ok' => true, 'trasy' => ttd_trasy_firm($firmy)]);

        case 'ttd_czas_kursu':
            // Projektant tras: czasy cyklu dokładnie jak przy rozliczaniu — porty (jakość), magazyn A (czekanie), statek i kapitan.
            $u = wymagaj_logowania();
            // skad / dokad — nie „a”: to nazwa akcji w adresie api/?a=…
            $a = ttd_planeta((string) ($_GET['skad'] ?? ''), $u);
            $b = ttd_planeta((string) ($_GET['dokad'] ?? ''), $u);
            $towar = mb_substr((string) ($_GET['towar'] ?? ''), 0, 40);
            $statek = null;
            $bonusy = null;
            $fid = (string) ($_GET['firma_id'] ?? '');
            if ($fid !== '' && ($f = ttd_moje_firmy($u)[$fid] ?? null)) {
                $statek = ttd_statek_firmy($f, (string) ($_GET['statek_id'] ?? ''));
                if ($statek && ttd_kapitanowie_dostepni()) $bonusy = ttd_kapitan_statku($fid, (string) $statek['id'])['bonusy'] ?? null;
            }
            $t = ['a_nazwa' => $a['nazwa'], 'b_nazwa' => $b['nazwa'], 'ax' => $a['x'], 'ay' => $a['y'], 'bx' => $b['x'], 'by_' => $b['y'],
                'towar' => $towar, 'ilosc_t' => max(0, (float) ($_GET['ilosc'] ?? 0)), 'tryb' => in_array($_GET['tryb'] ?? '', ['fracht', 'kontrakt'], true) ? $_GET['tryb'] : 'handel',
                // ładunek powrotny B → A (bez niego statek wraca pusty)
                'p_towar' => mb_substr((string) ($_GET['p_towar'] ?? ''), 0, 40) ?: null, 'p_ilosc_t' => max(0, (float) ($_GET['p_ilosc'] ?? 0)),
                'p_tryb' => in_array($_GET['p_tryb'] ?? '', ['fracht', 'kontrakt'], true) ? $_GET['p_tryb'] : 'handel', 'p_oplata_kr_t' => 0, 'oplata_kr_t' => 0,
                'z_zakladu' => !empty($_GET['z_zakladu']), 'p_z_zakladu' => !empty($_GET['p_z_zakladu'])];
            $teraz = czas_teraz();
            $cz = ttd_czasy_cyklu($t, $statek, $bonusy, $teraz);
            // Ceny z zapasami i Negocjacjami kapitana, dokładnie jak przy rozliczeniu. Tylko rynki jawne.
            $ceny = null;
            if (publ_jawna($a['nazwa']) && publ_jawna($b['nazwa'])) {
                $bon = $bonusy ?? ttd_bonusy(null);
                $ceny = ['tam' => $towar !== '' ? ttd_ceny_nogi($t, $bon, $teraz) : null, 'powrot' => ttd_powrot($t) ? ttd_ceny_nogi(ttd_noga($t, 1), $bon, $teraz) : null];
                if (ttd_polityka()) foreach (['tam', 'powrot'] as $nr => $klucz) {
                    if ($ceny[$klucz] !== null) $ceny[$klucz]['polityka'] = pol_wycena($fid, ttd_noga($t, $nr), (float) $ceny[$klucz]['a'], (float) $ceny[$klucz]['b'], $teraz);
                }
                // Dostawa do kontraktu Imperialnego: stawka i ile bieżący etap jeszcze przyjmie od tej firmy; null — teraz nic.
                foreach (['tam', 'powrot'] as $nr => $klucz) {
                    $n = ttd_noga($t, $nr);
                    if ($ceny[$klucz] === null || $n['tryb'] !== 'kontrakt' || !ttd_kol_kontrakt()) continue;
                    gosp_wymagaj('kontrakty');
                    $ceny[$klucz]['kontrakt'] = ktr_dla_nogi($n, $ceny[$klucz], $bon, $fid, (float) ($statek['ladownosc'] ?? 0), $teraz);
                }
            }
            odpowiedz($cz + ['ceny' => $ceny, 'powrot_dostepny' => ttd_kol_powrot(), 'tempo_t_h' => ttd_tempo_ladowania($statek), 'jakosc_a' => $cz['jakosc_a'] ?? ttd_port_jakosc($a['nazwa']),
                'jakosc_b' => $cz['jakosc_b'] ?? ttd_port_jakosc($b['nazwa'])]);

        case 'ttd_zaklady':
            // Projektant tras: surowce, które zakłady firm gracza przyjmą ze statku, i wyroby, które na statek wydadzą.
            $u = wymagaj_logowania();
            $w = [];
            $wydaja = [];
            $firmy = ttd_moje_firmy($u);
            // 'spis' i 'braki': wszystkie zakłady firm gracza i niewykonane SQL — okno trasy mówi z nich, czemu nie ma przycisku.
            $spis = [];
            $braki = [];
            gosp_wymagaj('zaklady_silnik');
            if (!zaklady_dostepne()) $braki[] = '092_zaklady.sql';
            if (!ttd_kol_zaklad()) $braki[] = '096_ttd_dostawa_do_zakladu.sql';
            if (!ttd_kol_zrodlo()) $braki[] = '097_ttd_zaladunek_z_zakladu.sql';
            if ($firmy && zaklady_dostepne()) {
                $Z = zak_wczytaj("status IN ('budowa','czynny','wyczerpany') AND firma_id IN (" . implode(',', array_fill(0, count($firmy), '?')) . ')', array_map('strval', array_keys($firmy)));
                $nazwy = $Z ? polaczenie_bazy()->query('SELECT kod, nazwa FROM gosp_towary')->fetchAll(PDO::FETCH_KEY_PAIR) : [];
                $opisz = fn(array $towary) => array_map(fn($k) => ['towar' => (string) $k, 'nazwa' => $nazwy[$k] ?? (string) $k], array_keys($towary));
                foreach ($Z as $z) {
                    $spis[] = ['firma_id' => (string) $z['firma_id'], 'firma' => (string) ($firmy[(string) $z['firma_id']]['nazwa'] ?? ''), 'planeta' => $z['planeta'], 'nazwa' => $z['nazwa'], 'status' => $z['status'],
                        'surowce' => $opisz(zak_surowce($z)), 'wyroby' => $opisz(zak_wyroby($z))];
                }
                $Z = array_filter($Z, fn($z) => $z['status'] !== 'budowa');
                if (ttd_kol_zaklad()) foreach ($Z as $z) foreach (zak_surowce($z) as $towar => $na) {
                    $w[] = ['firma_id' => (string) $z['firma_id'], 'planeta' => $z['planeta'], 'nazwa' => $z['nazwa'], 'towar' => (string) $towar, 'na_dobe' => round($na, 1),
                        'jest_t' => round($z['we'][$towar] ?? 0.0, 1), 'miejsce_t' => round(zak_miejsce_dostawy($z, (string) $towar), 1)];
                }
                if (ttd_kol_zrodlo()) {
                    $towary = polaczenie_bazy()->query('SELECT kod, nazwa, kategoria, cena_bazowa_kr_t FROM gosp_towary')->fetchAll(PDO::FETCH_UNIQUE | PDO::FETCH_ASSOC);
                    foreach ($Z as $z) foreach (zak_wyroby($z) as $towar => $na) {
                        if (!isset($towary[$towar])) continue;
                        $wydaja[] = ['firma_id' => (string) $z['firma_id'], 'planeta' => $z['planeta'], 'nazwa' => $z['nazwa'], 'towar' => (string) $towar, 'na_dobe' => round($na, 1), 'jest_t' => round($z['wy'][$towar] ?? 0.0, 1),
                            'towar_nazwa' => $towary[$towar]['nazwa'], 'kategoria' => $towary[$towar]['kategoria'], 'cena_kr_t' => (float) $towary[$towar]['cena_bazowa_kr_t']];
                    }
                }
            }
            odpowiedz(['zaklady' => $w, 'wydaja' => $wydaja, 'spis' => $spis, 'braki' => $braki, 'dostepne' => ttd_kol_zaklad()]);

        case 'ttd_trasy':
            $u = wymagaj_logowania();
            ttd_rozlicz_odczyt();
            odpowiedz(['trasy' => ttd_trasy_firm(ttd_moje_firmy($u)), 'dostepna' => ttd_dostepna(), 'blad_rozliczen' => $GLOBALS['ttd_blad_rozliczen'] ?? null]);

        case 'ttd_trasa_zapisz':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (!ttd_dostepna()) blad('Brak tabeli tras: zaimportuj aktualizację SQL z folderu SQL/.');
            $w = wejscie();
            $firmy = ttd_moje_firmy($u);
            $fid = (string) ($w['firma_id'] ?? '');
            if (!isset($firmy[$fid])) blad('Nie zarządzasz tą firmą.', 403);
            $sid = (string) ($w['statek_id'] ?? '');
            $statek = null;
            foreach ($firmy[$fid]['dane']['flota'] ?? [] as $s) if ((string) ($s['id'] ?? '') === $sid) $statek = $s;
            if (!$statek) blad('Ten statek nie należy do floty firmy.', 404);
            $a = ttd_planeta((string) ($w['a'] ?? ''), $u);
            $b = ttd_planeta((string) ($w['b'] ?? ''), $u);
            if ((int) $a['id'] === (int) $b['id']) blad('Trasa musi łączyć dwie różne planety.');
            // Unikaty (migracja 106): limit ładunku na kurs zawsze; kapitan z rangą — dopiero przy uruchomieniu trasy.
            $uruchom = ($w['status'] ?? '') === 'aktywna';
            [$towar, $ilosc, $tryb, $oplata] = ttd_ladunek_z_wejscia($w, $fid, $statek, $uruchom);
            // Ładunek powrotny (migracja 121): powrot: {towar, ilosc_t, tryb, oplata_kr_t}, null — wraca pusty,
            // brak pola (starsza wersja aplikacji w przeglądarce) — bez zmian.
            $zmianaPowrotu = array_key_exists('powrot', $w) && ttd_kol_powrot();
            $powrot = [null, null, 'handel', 0];
            if (is_array($w['powrot'] ?? null)) {
                if (!ttd_kol_powrot()) blad('Brak aktualizacji SQL/029 (ładunek powrotny). Zapisz trasę bez ładunku powrotnego albo wykonaj aktualizację.');
                $powrot = ttd_ladunek_z_wejscia($w['powrot'], $fid, $statek, $uruchom, 'Ładunek powrotny. ');
            }
            foreach ([[$tryb, $towar, $b, ''], [$powrot[2], $powrot[0], $a, 'Ładunek powrotny. ']] as [$x, $xt, $cel, $opis]) {
                if ($x === 'zaklad' && !ttd_jest_odbiorca($fid, (int) $cel['id'], (string) $xt)) blad("{$opis}Firma nie ma na {$cel['nazwa']} czynnego zakładu, który używa tego towaru.");
                if ($x !== 'kontrakt') continue;
                if ($powod = ttd_przemyt_blokuje_kontrakt($fid)) blad($opis . $powod);
                gosp_wymagaj('kontrakty');
                if (!ktr_szuka((int) $cel['id'], (string) $xt)) blad("{$opis}Na {$cel['nazwa']} nie ma otwartego kontraktu Imperialnego na ten towar.");
            }
            // Towar z magazynu własnego zakładu na planecie załadunku (migracja 177); czego brakuje, firma dokupi na rynku.
            $zrodlo = [!empty($w['z_zakladu']) && $tryb !== 'fracht', !empty($w['powrot']['z_zakladu']) && $powrot[0] !== null && $powrot[2] !== 'fracht'];
            foreach ([[$zrodlo[0], $towar, $a, ''], [$zrodlo[1], $powrot[0], $b, 'Ładunek powrotny. ']] as [$x, $xt, $skad, $opis]) {
                if (!$x) continue;
                if (!ttd_kol_zrodlo()) blad($opis . 'Brak aktualizacji SQL/097 (załadunek z własnego zakładu).');
                if (!ttd_jest_dostawca($fid, (int) $skad['id'], (string) $xt)) blad("{$opis}Firma nie ma na {$skad['nazwa']} zakładu, który wydaje ten towar.");
            }
            $status = in_array($w['status'] ?? '', ['szkic', 'aktywna', 'wstrzymana'], true) ? $w['status'] : 'szkic';
            if ($status === 'aktywna' && !ttd_etap2()) blad('Brak aktualizacji SQL etapu 2 (kursy tras) — zapisz szkic.');
            if ($status === 'aktywna' && ttd_polityka() && ($powod = pol_odmowa_trasy($fid, [[$a['nazwa'], $b['nazwa'], $towar], ...($powrot[0] !== null ? [[$b['nazwa'], $a['nazwa'], (string) $powrot[0]]] : [])]))) blad($powod);
            ttd_rozlicz();
            $db = polaczenie_bazy();
            $id = (int) ($w['id'] ?? 0);
            $kolTryb = ttd_etap2() ? ', tryb=?' : '';
            $stara = null;
            $bezZmian = false;
            if ($id) {
                $q = $db->prepare('SELECT * FROM ttd_trasy WHERE id = ?');
                $q->execute([$id]);
                $stara = $q->fetch(PDO::FETCH_ASSOC);
                if (!$stara || !isset($firmy[(string) $stara['firma_id']])) blad('Nie ma takiej trasy w twoich firmach.', 404);
                $dziala = $stara['status'] === 'aktywna';
                $tenStatek = $stara['statek_id'] === $sid && $stara['firma_id'] === $fid;
                $bezZmian = $dziala && $tenStatek && (int) $stara['planeta_a'] === (int) $a['id'] && (int) $stara['planeta_b'] === (int) $b['id'];
                if ($dziala && $status === 'aktywna' && $tenStatek && !$bezZmian && $stara['start_s'] !== null && ttd_kol_nastepna()) {
                    // Inne planety: statek kończy bieżący kurs, sprzedaje ładunek i dopiero wtedy leci na nowy start (ttd_rozlicz, ttd_przejdz).
                    $p = $zmianaPowrotu ? $powrot : [$stara['p_towar'] ?? null, $stara['p_ilosc_t'] ?? null, $stara['p_tryb'] ?? 'handel', $stara['p_oplata_kr_t'] ?? 0];
                    $plan = ['planeta_a' => (int) $a['id'], 'planeta_b' => (int) $b['id'], 'a' => $a['nazwa'], 'b' => $b['nazwa'], 'towar' => $towar, 'ilosc_t' => $ilosc, 'tryb' => $tryb,
                        'z_zakladu' => $zrodlo[0], 'oplata_kr_t' => $oplata, 'powrot' => $p[0] ? ['towar' => $p[0], 'ilosc_t' => (float) $p[1], 'tryb' => $p[2], 'oplata_kr_t' => (float) $p[3],
                            'z_zakladu' => $zmianaPowrotu ? $zrodlo[1] : !empty($stara['p_z_zakladu'])] : null];
                    // Wcześniejsze „zatrzymaj po…” już nie obowiązuje; czekanie na zapłatę zostaje, bo ładunek dalej jest na pokładzie.
                    $db->prepare('UPDATE ttd_trasy SET nastepna = ?, nastepna_od_s = ?' . (ttd_kol_zatrzymaj() && ($stara['zatrzymaj_po'] ?? null) !== 'zaplata' ? ', zatrzymaj_po = NULL, zatrzymaj_od_s = NULL' : '') . ' WHERE id = ?')
                        ->execute([json_encode($plan, JSON_UNESCAPED_UNICODE), czas_teraz(), $id]);
                    odpowiedz(['ok' => true, 'id' => $id, 'trasy' => ttd_trasy_firm($firmy)]);
                }
                // Zatrzymanie przed podmianą planet i statku: postój liczy się jeszcze ze starej trasy, więc nikt się nie teleportuje.
                if ($dziala && (!$bezZmian || $status !== 'aktywna')) ttd_zatrzymaj($id, $status === 'aktywna' ? 'wstrzymana' : $status);
                elseif ($bezZmian && ttd_kol_nastepna()) $db->prepare('UPDATE ttd_trasy SET nastepna = NULL, nastepna_od_s = NULL WHERE id = ?')->execute([$id]);
                $par = [$fid, $sid, $a['id'], $b['id'], $towar, $ilosc, $oplata];
                if ($kolTryb) $par[] = $tryb;
                $db->prepare("UPDATE ttd_trasy SET firma_id=?, statek_id=?, planeta_a=?, planeta_b=?, towar=?, ilosc_t=?, oplata_kr_t=?{$kolTryb} WHERE id=?")
                    ->execute([...$par, $id]);
            } else {
                $par = [$fid, $sid, $a['id'], $b['id'], $towar, $ilosc, $oplata, 'szkic', (string) $u['login']];
                if ($kolTryb) $par[] = $tryb;
                $db->prepare('INSERT INTO ttd_trasy (firma_id, statek_id, planeta_a, planeta_b, towar, ilosc_t, oplata_kr_t, status, autor_login'
                    . ($kolTryb ? ', tryb' : '') . ') VALUES (?,?,?,?,?,?,?,?,?' . ($kolTryb ? ',?' : '') . ')')->execute($par);
                $id = (int) $db->lastInsertId();
            }
            if (ttd_kol_zrodlo()) $db->prepare('UPDATE ttd_trasy SET z_zakladu = ?' . ($zmianaPowrotu ? ', p_z_zakladu = ' . (int) $zrodlo[1] : '') . ' WHERE id = ?')->execute([(int) $zrodlo[0], $id]);
            if ($zmianaPowrotu) $db->prepare('UPDATE ttd_trasy SET p_towar = ?, p_ilosc_t = ?, p_tryb = ?, p_oplata_kr_t = ? WHERE id = ?')->execute([...$powrot, $id]);
            // Działająca trasa z tymi samymi planetami i statkiem leci dalej (nowy towar, ilość i opłata od następnego kursu);
            // uruchomienie albo inny statek — leci na A z miejsca, w którym stoi.
            if ($status === 'aktywna') {
                if (!$bezZmian) ttd_uruchom($id);
                elseif ($zmianaPowrotu) ttd_powrot_dopasuj($id, $stara);
            } else $db->prepare('UPDATE ttd_trasy SET status = ? WHERE id = ?')->execute([$status, $id]);
            odpowiedz(['ok' => true, 'id' => $id, 'trasy' => ttd_trasy_firm($firmy)]);

        case 'ttd_trasa_usun':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $firmy = ttd_moje_firmy($u);
            if (!$firmy || !ttd_dostepna()) blad('Nie ma takiej trasy.', 404);
            if (ttd_etap2()) {
                // Rozlicz to, co już przewiózł, i zostaw statek na planecie załadunku.
                ttd_rozlicz_odczyt();
                $q = polaczenie_bazy()->prepare('SELECT firma_id FROM ttd_trasy WHERE id = ?');
                $q->execute([(int) (wejscie()['id'] ?? 0)]);
                if (isset($firmy[(string) $q->fetchColumn()])) ttd_zatrzymaj((int) wejscie()['id']);
            }
            $q = polaczenie_bazy()->prepare('DELETE FROM ttd_trasy WHERE id = ? AND firma_id IN (' . implode(',', array_fill(0, count($firmy), '?')) . ')');
            $q->execute([(int) (wejscie()['id'] ?? 0), ...array_keys($firmy)]);
            if (!$q->rowCount()) blad('Nie ma takiej trasy w twoich firmach.', 404);
            odpowiedz(['ok' => true, 'trasy' => ttd_trasy_firm($firmy)]);
    }
}

// ---------- firmy i statki (jak w OpenTTD: założenie firmy z kredytem, zakup pojazdu w doku) ----------
//
// Firma przewozowa to zwykła firma z profilem „transport” (dokument 'firmy', rachunek w banku
// świata 'f:<id>'), z dodatkowym blokiem dane.ttd: siedziba, data założenia, kredyt. Jeden gracz zakłada w jednym
// świecie jedną taką firmę. Statek kupiony w stoczni trafia do dane.flota z klasą z katalogu (ładowność, napęd,
// utrzymanie) i planetą postoju. Odsetki kredytu i utrzymanie floty nalicza ttd_rozlicz (etap 2).

const TTD_KREDYT_START = 1000000;     // kredyt startowy nowej firmy (kr)
const TTD_START_STATKI = 5;             // tyle lekkich frachtowców dostaje za darmo nowa firma (tylko instancje)
const TTD_START_KLASA = 'yt1300';
const TTD_START_WARTOSC = 1060000;    // scenariusz startu: flota i gotówka razem (pięć Wayfarerów)
const TTD_KREDYT_MAKS = 5000000;      // górny limit kredytu
const TTD_KREDYT_KROK = 100000;       // pożyczka i spłata w krokach po 100 tys.
const TTD_KREDYT_PROCENT_ROK = 4.0;   // oprocentowanie roczne (naliczanie: etap 2)

// Katalog statków. od_roku: rok gry (1|1|0 = Proklamacja), od którego stocznie je sprzedają — jak daty
// wprowadzenia pojazdów w OpenTTD. hipernaped: klasa napędu (1 — dwa razy szybszy skok niż 2, 3 — półtora raza
// wolniejszy). kategorie: jakie ładunki wolno wozić (null — każde). typ: lekki | sredni | ciezki (filtr w stoczni).
// stocznie: gdzie statek jest w sprzedaży => mnożnik ceny katalogowej (cena_kr) w tej stoczni; jedna stocznia —
// model na wyłączność. Cenę liczy ttd_cena_rynkowa (api/ttd_swiat.php). Kodów nie zmieniać: mają je kupione statki.
// uzbrojenie (0–5): obrona przed piratami (api/ttd_piraci.php). skrytki_t: miejsce poza manifestem na zakazane przesyłki (api/ttd_przemyt.php).
const TTD_KLASY = [
    // — lekkie —
    'yt1300' => ['nazwa' => 'YT-1300 (lekki frachtowiec)', 'typ' => 'lekki', 'ladownosc_t' => 100, 'cena_kr' => 100000, 'utrzymanie_kr_doba' => 300, 'ladowanie_t_h' => 400, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0, 'Lothal' => 1.08, 'Coruscant' => 1.15],
        'opis' => 'Tani i wszędobylski. Mały ładunek, dobry na drogie towary.'],
    'ghtroc720' => ['nazwa' => 'Ghtroc 720', 'typ' => 'lekki', 'ladownosc_t' => 135, 'cena_kr' => 125000, 'utrzymanie_kr_doba' => 350, 'ladowanie_t_h' => 400, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Sluis Van' => 1.0, 'Eriadu' => 1.06],
        'opis' => 'Lekki frachtowiec o nieco większej ładowni niż YT-1300.'],
    'hwk290' => ['nazwa' => 'HWK-290', 'typ' => 'lekki', 'ladownosc_t' => 75, 'cena_kr' => 150000, 'utrzymanie_kr_doba' => 325, 'ladowanie_t_h' => 400, 'hipernaped' => 1, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0],
        'opis' => 'Mała ładownia, szybki skok. Na drogie ładunki i długie trasy.'],
    'wayfarer' => ['nazwa' => 'Wayfarer (transportowiec modułowy)', 'typ' => 'lekki', 'ladownosc_t' => 220, 'cena_kr' => 212000, 'utrzymanie_kr_doba' => 425, 'ladowanie_t_h' => 900, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Kuat' => 1.0],
        'opis' => 'Największy z lekkich. Wymienny moduł ładowni skraca postój w porcie.'],
    'yt2400' => ['nazwa' => 'YT-2400 (lekki frachtowiec)', 'typ' => 'lekki', 'ladownosc_t' => 150, 'cena_kr' => 238000, 'utrzymanie_kr_doba' => 400, 'ladowanie_t_h' => 500, 'hipernaped' => 1.5, 'od_roku' => 6, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0],
        'opis' => 'Następca YT-1300: większy i szybszy.'],
    'yt1300_przerobiony' => ['nazwa' => 'YT-1300 po przeróbkach', 'typ' => 'lekki', 'ladownosc_t' => 80, 'cena_kr' => 600000, 'utrzymanie_kr_doba' => 1100, 'ladowanie_t_h' => 500, 'hipernaped' => 0.5, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0, 'Sullust' => 1.1], 'uzbrojenie' => 3, 'skrytki_t' => 5,
        'opis' => 'Stary frachtowiec z wyczynowym hipernapędem 0,5. Najszybszy skok w katalogu, na małe i drogie ładunki.'],
    'gx1' => ['nazwa' => 'GX1 Short Hauler', 'typ' => 'lekki', 'ladownosc_t' => 60, 'cena_kr' => 44000, 'utrzymanie_kr_doba' => 175, 'ladowanie_t_h' => 300, 'hipernaped' => 3, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0, 'Sluis Van' => 1.02, 'Eriadu' => 1.05], 'uzbrojenie' => 0, 'skrytki_t' => 0,
        'opis' => 'Najtańszy statek w katalogu. Wolny skok, na sąsiednie układy.'],
    'yt1000' => ['nazwa' => 'YT-1000', 'typ' => 'lekki', 'ladownosc_t' => 75, 'cena_kr' => 62000, 'utrzymanie_kr_doba' => 225, 'ladowanie_t_h' => 350, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0, 'Coruscant' => 1.12], 'uzbrojenie' => 0, 'skrytki_t' => 1,
        'opis' => 'Poprzednik YT-1300: mniejszy i tańszy w utrzymaniu.'],
    'barloz' => ['nazwa' => 'Barloz', 'typ' => 'lekki', 'ladownosc_t' => 120, 'cena_kr' => 78000, 'utrzymanie_kr_doba' => 450, 'ladowanie_t_h' => 300, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0, 'Sluis Van' => 1.05], 'uzbrojenie' => 1, 'skrytki_t' => 1,
        'opis' => 'Stary kadłub: tani przy zakupie, drogi w utrzymaniu.'],
    'g9_rigger' => ['nazwa' => 'G9 Rigger', 'typ' => 'lekki', 'ladownosc_t' => 90, 'cena_kr' => 88000, 'utrzymanie_kr_doba' => 300, 'ladowanie_t_h' => 400, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0, 'Sullust' => 1.05], 'uzbrojenie' => 1, 'skrytki_t' => 1,
        'opis' => 'Prosty frachtowiec z obrotowym skrzydłem, lubiany przez małe firmy.'],
    'tl1800' => ['nazwa' => 'Suwantek TL-1800', 'typ' => 'lekki', 'ladownosc_t' => 110, 'cena_kr' => 70000, 'utrzymanie_kr_doba' => 325, 'ladowanie_t_h' => 450, 'hipernaped' => 2.5, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Sullust' => 1.0, 'Eriadu' => 1.04], 'uzbrojenie' => 0, 'skrytki_t' => 0,
        'opis' => 'Pakowny i tani, ale powolny.'],
    'vcx100' => ['nazwa' => 'VCX-100', 'typ' => 'lekki', 'ladownosc_t' => 130, 'cena_kr' => 206000, 'utrzymanie_kr_doba' => 475, 'ladowanie_t_h' => 500, 'hipernaped' => 1.5, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0, 'Lothal' => 1.06], 'uzbrojenie' => 3, 'skrytki_t' => 3,
        'opis' => 'Solidny frachtowiec z wieżyczkami i miejscem na mały prom.'],
    'yv666' => ['nazwa' => 'YV-666', 'typ' => 'lekki', 'ladownosc_t' => 165, 'cena_kr' => 188000, 'utrzymanie_kr_doba' => 475, 'ladowanie_t_h' => 500, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0, 'Rendili' => 1.06], 'uzbrojenie' => 3, 'skrytki_t' => 2,
        'opis' => 'Wysoki, pakowny kadłub z mocnym uzbrojeniem.'],
    'yv929' => ['nazwa' => 'YV-929 (uzbrojony frachtowiec)', 'typ' => 'lekki', 'ladownosc_t' => 200, 'cena_kr' => 325000, 'utrzymanie_kr_doba' => 650, 'ladowanie_t_h' => 600, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0], 'uzbrojenie' => 5, 'skrytki_t' => 1,
        'opis' => 'Najciężej uzbrojony z lekkich. Na trasy, na których robi się niebezpiecznie.'],
    'st70' => ['nazwa' => 'ST-70 (kuter patrolowy)', 'typ' => 'lekki', 'ladownosc_t' => 50, 'cena_kr' => 238000, 'utrzymanie_kr_doba' => 450, 'ladowanie_t_h' => 300, 'hipernaped' => 1, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Sluis Van' => 1.0, 'Balmorra' => 1.05], 'uzbrojenie' => 4, 'skrytki_t' => 1,
        'opis' => 'Dawny kuter wojskowy. Mała ładownia, szybki skok, dwa działa.'],
    'kurier_sienar' => ['nazwa' => 'Kurier Sienar', 'typ' => 'lekki', 'ladownosc_t' => 30, 'cena_kr' => 400000, 'utrzymanie_kr_doba' => 750, 'ladowanie_t_h' => 300, 'hipernaped' => 0.75, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Lothal' => 1.0, 'Coruscant' => 1.08], 'uzbrojenie' => 1, 'skrytki_t' => 2,
        'opis' => 'Bardzo szybki kurier na próbki, dane, biżuterię i aurodium.'],
    'jacht_nubian' => ['nazwa' => 'Jacht kurierski Nubian', 'typ' => 'lekki', 'ladownosc_t' => 40, 'cena_kr' => 688000, 'utrzymanie_kr_doba' => 1300, 'ladowanie_t_h' => 250, 'hipernaped' => 0.9, 'od_roku' => 0, 'kategorie' => ['luksus', 'kultura', 'tekstylia', 'medycyna', 'przyprawy'],
        'stocznie' => ['Nubia' => 1.0], 'uzbrojenie' => 0, 'skrytki_t' => 1,
        'opis' => 'Elegancki i szybki. Dzieła sztuki, perfumy, jedwab i leki.'],
    'yt2000' => ['nazwa' => 'YT-2000', 'typ' => 'lekki', 'ladownosc_t' => 115, 'cena_kr' => 188000, 'utrzymanie_kr_doba' => 375, 'ladowanie_t_h' => 500, 'hipernaped' => 1.75, 'od_roku' => 3, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0], 'uzbrojenie' => 2, 'skrytki_t' => 2,
        'opis' => 'Nowszy YT z kabiną pośrodku i lepszym polem ostrzału.'],
    // — średnie —
    'lantillian' => ['nazwa' => 'Lantillian Short Hauler', 'typ' => 'sredni', 'ladownosc_t' => 900, 'cena_kr' => 525000, 'utrzymanie_kr_doba' => 1100, 'ladowanie_t_h' => 1500, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Eriadu' => 1.0, 'Sluis Van' => 1.04], 'uzbrojenie' => 1, 'skrytki_t' => 0,
        'opis' => 'Pomost między lekkimi i średnimi: pierwszy większy statek małej firmy.'],
    'barka_kolonialna' => ['nazwa' => 'Barka kolonialna TGM', 'typ' => 'sredni', 'ladownosc_t' => 2500, 'cena_kr' => 1060000, 'utrzymanie_kr_doba' => 1900, 'ladowanie_t_h' => 2500, 'hipernaped' => 3, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Eriadu' => 1.0, 'Nubia' => 1.06], 'uzbrojenie' => 0, 'skrytki_t' => 0,
        'opis' => 'Prosta barka na materiały budowlane, pojazdy i zaopatrzenie kolonii.'],
    'ekspres_nubia' => ['nazwa' => 'Ekspres towarowy Nubia', 'typ' => 'sredni', 'ladownosc_t' => 1200, 'cena_kr' => 4750000, 'utrzymanie_kr_doba' => 4500, 'ladowanie_t_h' => 2500, 'hipernaped' => 0.75, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Nubia' => 1.0], 'uzbrojenie' => 1, 'skrytki_t' => 0,
        'opis' => 'Szybki statek na terminowe ładunki każdego rodzaju.'],
    'chemikaliowiec' => ['nazwa' => 'Chemikaliowiec Sullust', 'typ' => 'sredni', 'ladownosc_t' => 16000, 'cena_kr' => 6500000, 'utrzymanie_kr_doba' => 6500, 'ladowanie_t_h' => 20000, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => ['chemia', 'paliwo'],
        'stocznie' => ['Sullust' => 1.0, 'Fondor' => 1.07], 'uzbrojenie' => 0, 'skrytki_t' => 0,
        'opis' => 'Kwasoodporne zbiorniki na chemikalia, chłodziwa i paliwa.'],
    'autotransporter' => ['nazwa' => 'Autotransporter SoroSuub', 'typ' => 'sredni', 'ladownosc_t' => 5000, 'cena_kr' => 3380000, 'utrzymanie_kr_doba' => 3750, 'ladowanie_t_h' => 6000, 'hipernaped' => 1.5, 'od_roku' => 0, 'kategorie' => ['pojazdy', 'technika'],
        'stocznie' => ['Sullust' => 1.0, 'Corellia' => 1.08], 'uzbrojenie' => 0, 'skrytki_t' => 0,
        'opis' => 'Wielopokładowiec na śmigacze, skutery i droidy.'],
    'transport_kolonialny' => ['nazwa' => 'Transportowiec kolonialny', 'typ' => 'sredni', 'ladownosc_t' => 4500, 'cena_kr' => 1750000, 'utrzymanie_kr_doba' => 2750, 'ladowanie_t_h' => 3500, 'hipernaped' => 3, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Lothal' => 1.0],
        'opis' => 'Najtańszy średni statek: wolny i prosty, na krótkie trasy.'],
    'kontenerowiec' => ['nazwa' => 'Frachtowiec kontenerowy', 'typ' => 'sredni', 'ladownosc_t' => 6000, 'cena_kr' => 3120000, 'utrzymanie_kr_doba' => 3500, 'ladowanie_t_h' => 6000, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0, 'Eriadu' => 0.94, 'Fondor' => 1.05, 'Coruscant' => 1.14],
        'opis' => 'Uniwersalny przewoźnik dóbr przemysłowych i technicznych.'],
    'chlodniczy' => ['nazwa' => 'Frachtowiec chłodniczy', 'typ' => 'sredni', 'ladownosc_t' => 2000, 'cena_kr' => 3750000, 'utrzymanie_kr_doba' => 4500, 'ladowanie_t_h' => 4000, 'hipernaped' => 1, 'od_roku' => 0, 'kategorie' => ['zywnosc', 'medycyna'],
        'stocznie' => ['Sluis Van' => 1.0, 'Eriadu' => 1.04, 'Corellia' => 1.1],
        'opis' => 'Szybki, z ładownią chłodzoną: żywność i medykamenty.'],
    'liniowiec_senat' => ['nazwa' => 'Liniowiec towarowy „Senat”', 'typ' => 'sredni', 'ladownosc_t' => 2500, 'cena_kr' => 11900000, 'utrzymanie_kr_doba' => 8000, 'ladowanie_t_h' => 3000, 'hipernaped' => 0.75, 'od_roku' => 0, 'kategorie' => ['luksus', 'kultura', 'tekstylia', 'przyprawy', 'medycyna'],
        'stocznie' => ['Coruscant' => 1.0],
        'opis' => 'Najszybszy z większych statków. Luksus, kultura, tekstylia, przyprawy i medykamenty.'],
    'transport_techniki' => ['nazwa' => 'Pancerny transportowiec techniki', 'typ' => 'sredni', 'ladownosc_t' => 12000, 'cena_kr' => 6000000, 'utrzymanie_kr_doba' => 5500, 'ladowanie_t_h' => 7000, 'hipernaped' => 1.5, 'od_roku' => 0, 'kategorie' => ['bron', 'technika', 'pojazdy'],
        'stocznie' => ['Balmorra' => 1.0],
        'opis' => 'Opancerzone ładownie na droidy, silniki i inną technikę (a z czasem broń).'],
    'gr75' => ['nazwa' => 'GR-75 (transportowiec średni)', 'typ' => 'sredni', 'ladownosc_t' => 19000, 'cena_kr' => 10000000, 'utrzymanie_kr_doba' => 9000, 'ladowanie_t_h' => 12000, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Sluis Van' => 1.0, 'Rendili' => 1.05, 'Coruscant' => 1.16],
        'opis' => 'Sprawdzony transportowiec średni.'],
    'modulowiec_sluis' => ['nazwa' => 'Transportowiec modułowy Sluis Van', 'typ' => 'sredni', 'ladownosc_t' => 28000, 'cena_kr' => 15000000, 'utrzymanie_kr_doba' => 11500, 'ladowanie_t_h' => 40000, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Sluis Van' => 1.0],
        'opis' => 'Ładuje całe moduły zamiast skrzyń: bardzo krótki postój, najlepszy na krótkich trasach.'],
    'tankowiec' => ['nazwa' => 'Tankowiec', 'typ' => 'sredni', 'ladownosc_t' => 30000, 'cena_kr' => 11200000, 'utrzymanie_kr_doba' => 10000, 'ladowanie_t_h' => 30000, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => ['paliwo'],
        'stocznie' => ['Fondor' => 1.0, 'Eriadu' => 1.04, 'Kuat' => 1.12],
        'opis' => 'Wyłącznie paliwa: paliwo reaktorowe i gaz tibanna.'],
    'opancerzony_balmorra' => ['nazwa' => 'Frachtowiec opancerzony Balmorra', 'typ' => 'sredni', 'ladownosc_t' => 24000, 'cena_kr' => 11000000, 'utrzymanie_kr_doba' => 8500, 'ladowanie_t_h' => 14000, 'hipernaped' => 2, 'od_roku' => 2, 'kategorie' => ['przemysl', 'technika', 'bron', 'pojazdy'],
        'stocznie' => ['Balmorra' => 1.0],
        'opis' => 'Tania tona, ale tylko wyroby przemysłu, technika i broń.'],
    'frachtowiec_fondor' => ['nazwa' => 'Szybki frachtowiec Fondor', 'typ' => 'sredni', 'ladownosc_t' => 15000, 'cena_kr' => 16900000, 'utrzymanie_kr_doba' => 12000, 'ladowanie_t_h' => 12000, 'hipernaped' => 1, 'od_roku' => 3, 'kategorie' => null,
        'stocznie' => ['Fondor' => 1.0],
        'opis' => 'Prawie dwa razy większy od Gozanti przy tym samym napędzie.'],
    'gozanti_c' => ['nazwa' => 'Gozanti (krążownik transportowy)', 'typ' => 'sredni', 'ladownosc_t' => 8000, 'cena_kr' => 7500000, 'utrzymanie_kr_doba' => 7500, 'ladowanie_t_h' => 8000, 'hipernaped' => 1, 'od_roku' => 5, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0, 'Lothal' => 1.07],
        'opis' => 'Uzbrojony i szybki — na niebezpieczne szlaki.'],
    // — ciężkie —
    'xiytiar' => ['nazwa' => 'Xiytiar (transportowiec TransGalMeg)', 'typ' => 'ciezki', 'ladownosc_t' => 50000, 'cena_kr' => 16200000, 'utrzymanie_kr_doba' => 20000, 'ladowanie_t_h' => 18000, 'hipernaped' => 3, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Eriadu' => 1.0, 'Rendili' => 1.05], 'uzbrojenie' => 1, 'skrytki_t' => 0,
        'opis' => 'Tani duży transportowiec. Wolny i rzadko odnawiany.'],
    'drzewowiec' => ['nazwa' => 'Masowiec budowlany', 'typ' => 'ciezki', 'ladownosc_t' => 110000, 'cena_kr' => 24400000, 'utrzymanie_kr_doba' => 19000, 'ladowanie_t_h' => 45000, 'hipernaped' => 3, 'od_roku' => 0, 'kategorie' => ['budownictwo', 'surowiec'],
        'stocznie' => ['Bilbringi' => 1.0, 'Eriadu' => 1.03], 'uzbrojenie' => 0, 'skrytki_t' => 0,
        'opis' => 'Permabeton, drewno, prefabrykaty i surowce.'],
    'bff1' => ['nazwa' => 'BFF-1 (masowiec koreliański)', 'typ' => 'ciezki', 'ladownosc_t' => 95000, 'cena_kr' => 33800000, 'utrzymanie_kr_doba' => 23500, 'ladowanie_t_h' => 32000, 'hipernaped' => 2, 'od_roku' => 2, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0, 'Fondor' => 1.06], 'uzbrojenie' => 1, 'skrytki_t' => 0,
        'opis' => 'Kontenerowy masowiec CEC z szybkim przeładunkiem.'],
    'kontenerowiec_kdy' => ['nazwa' => 'Kontenerowiec KDY', 'typ' => 'ciezki', 'ladownosc_t' => 45000, 'cena_kr' => 27500000, 'utrzymanie_kr_doba' => 19000, 'ladowanie_t_h' => 35000, 'hipernaped' => 1.5, 'od_roku' => 0, 'kategorie' => ['przemysl', 'technika', 'surowiec', 'budownictwo', 'pojazdy'],
        'stocznie' => ['Kuat' => 1.0],
        'opis' => 'Dostawca wielkich stoczni: metale, podzespoły i sprzęt, szybciej niż Action IV.'],
    'neutron_star' => ['nazwa' => 'Neutron Star (krążownik masowy)', 'typ' => 'ciezki', 'ladownosc_t' => 60000, 'cena_kr' => 23100000, 'utrzymanie_kr_doba' => 24000, 'ladowanie_t_h' => 22000, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Rendili' => 1.0],
        'opis' => 'Starszy kadłub: tani przy zakupie, drogi w utrzymaniu.'],
    'action4' => ['nazwa' => 'Action IV (transportowiec)', 'typ' => 'ciezki', 'ladownosc_t' => 75000, 'cena_kr' => 31200000, 'utrzymanie_kr_doba' => 22500, 'ladowanie_t_h' => 25000, 'hipernaped' => 2, 'od_roku' => 0, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0, 'Rendili' => 1.08, 'Coruscant' => 1.15],
        'opis' => 'Masowiec CEC — kręgosłup handlu galaktycznego.'],
    'masowiec_zbozowy' => ['nazwa' => 'Masowiec zbożowy', 'typ' => 'ciezki', 'ladownosc_t' => 90000, 'cena_kr' => 20600000, 'utrzymanie_kr_doba' => 17000, 'ladowanie_t_h' => 40000, 'hipernaped' => 3, 'od_roku' => 0, 'kategorie' => ['zywnosc', 'rolnictwo'],
        'stocznie' => ['Lothal' => 0.95, 'Eriadu' => 1.0],
        'opis' => 'Wolny silos dla planet, które same się nie wyżywią. Tylko żywność i płody rolne.'],
    'botajef' => ['nazwa' => 'Barka rudowa Botajef', 'typ' => 'ciezki', 'ladownosc_t' => 200000, 'cena_kr' => 50000000, 'utrzymanie_kr_doba' => 35000, 'ladowanie_t_h' => 40000, 'hipernaped' => 3, 'od_roku' => 0, 'kategorie' => ['surowiec'],
        'stocznie' => ['Bilbringi' => 1.0, 'Fondor' => 1.06, 'Kuat' => 1.1],
        'opis' => 'Powolna, ogromna. Tylko surowce.'],
    'masowiec_rendili' => ['nazwa' => 'Masowiec Rendili', 'typ' => 'ciezki', 'ladownosc_t' => 130000, 'cena_kr' => 35600000, 'utrzymanie_kr_doba' => 29000, 'ladowanie_t_h' => 28000, 'hipernaped' => 3, 'od_roku' => 1, 'kategorie' => null,
        'stocznie' => ['Rendili' => 1.0],
        'opis' => 'Najtańsza tona wśród ciężkich statków na każdy ładunek, ale wolny skok.'],
    'holownik_bilbringi' => ['nazwa' => 'Holownik kontenerowy Bilbringi', 'typ' => 'ciezki', 'ladownosc_t' => 240000, 'cena_kr' => 45000000, 'utrzymanie_kr_doba' => 37500, 'ladowanie_t_h' => 60000, 'hipernaped' => 4, 'od_roku' => 2, 'kategorie' => ['surowiec', 'przemysl', 'budownictwo'],
        'stocznie' => ['Bilbringi' => 1.0],
        'opis' => 'Ciągnie sznur kontenerów: ogromny ładunek, najwolniejszy skok w katalogu.'],
    'action6' => ['nazwa' => 'Action VI (barka towarowa)', 'typ' => 'ciezki', 'ladownosc_t' => 100000, 'cena_kr' => 40000000, 'utrzymanie_kr_doba' => 27500, 'ladowanie_t_h' => 30000, 'hipernaped' => 2, 'od_roku' => 3, 'kategorie' => null,
        'stocznie' => ['Corellia' => 1.0],
        'opis' => 'Nowsza, większa wersja Action IV.'],
    'supertankowiec' => ['nazwa' => 'Supertankowiec Fondor', 'typ' => 'ciezki', 'ladownosc_t' => 140000, 'cena_kr' => 38800000, 'utrzymanie_kr_doba' => 31000, 'ladowanie_t_h' => 90000, 'hipernaped' => 2.5, 'od_roku' => 4, 'kategorie' => ['paliwo'],
        'stocznie' => ['Fondor' => 1.0],
        'opis' => 'Prawie pięć tankowców w jednym kadłubie. Tylko paliwa.'],
    'rudowiec_kdy' => ['nazwa' => 'Rudowiec stoczniowy KDY', 'typ' => 'ciezki', 'ladownosc_t' => 350000, 'cena_kr' => 118800000, 'utrzymanie_kr_doba' => 70000, 'ladowanie_t_h' => 100000, 'hipernaped' => 2, 'od_roku' => 6, 'kategorie' => ['surowiec'],
        'stocznie' => ['Kuat' => 1.0],
        'opis' => 'Największy statek w katalogu, zbudowany do zaopatrywania stoczni Kuat. Tylko surowce.'],
    'star_galleon' => ['nazwa' => 'Star Galleon (uzbrojony transportowiec)', 'typ' => 'ciezki', 'ladownosc_t' => 100000, 'cena_kr' => 61200000, 'utrzymanie_kr_doba' => 45000, 'ladowanie_t_h' => 50000, 'hipernaped' => 1.5, 'od_roku' => 8, 'kategorie' => null,
        'stocznie' => ['Kuat' => 1.0],
        'opis' => 'Szybszy i sprawniej ładowany niż Action VI, ale kosztowny.'],
];

// Stocznie: planety, w których można kupić statek (dok w OpenTTD). Ofertę każdej wyznacza TTD_KLASY[…]['stocznie'].
const TTD_STOCZNIE = ['Kuat', 'Corellia', 'Fondor', 'Sluis Van', 'Rendili', 'Bilbringi', 'Balmorra', 'Eriadu', 'Lothal', 'Coruscant', 'Nubia', 'Sullust'];

// Cały katalog: wbudowany i modele dodane przez MG (dokument 'ttd_klasy_mg', tabela klasy_statkow_ttd_mg, osobna w każdym świecie).
// Model MG ma kod 'mg_…' i może być wycofany: stocznie go nie budują ani nie sprzedają, a istniejące statki pływają dalej.
function ttd_klasy(bool $odNowa = false): array
{
    static $w = [];
    $k = instancja_kod() ?? '';
    if ($odNowa) unset($w[$k]);
    return $w[$k] ??= TTD_KLASY + (array) wczytaj('ttd_klasy_mg', []);
}

// Rok gry teraz: rok kalendarza (czas polski) − 2010; w instancji od Proklamacji zaczyna się od 0.
function ttd_rok(): int
{
    return (int) date('Y', czas_teraz()) - 2010;
}

// Kategorie ładunku statku: z katalogu klasy (kupione wcześniej statki też dostają nowe kategorie), inaczej z floty firmy.
function ttd_kategorie_statku(array $s): ?array
{
    $k = isset(ttd_klasy()[$s['klasa'] ?? '']) ? ttd_klasy()[$s['klasa']]['kategorie'] : ($s['kategorie'] ?? null);
    return is_array($k) ? $k : null;
}

// Utrzymanie statku z katalogu klasy (także kupionego przed zmianą cennika), inaczej zapisane we flocie.
function ttd_utrzymanie_statku(array $s): float
{
    return (float) (ttd_klasy()[$s['klasa'] ?? '']['utrzymanie_kr_doba'] ?? $s['utrzymanie_kr_doba'] ?? 0);
}

function ttd_katalog(): array
{
    $rok = ttd_rok();
    $w = [];
    $d = ttd_swiat();
    $plac = [];
    foreach ($d['rynek'] ?? [] as $o) $plac[$o['klasa']][$o['st']] = ($plac[$o['klasa']][$o['st']] ?? 0) + 1;
    foreach (ttd_klasy() as $kod => $k) {
        $ceny = [];
        $dni = [];
        foreach (array_keys($k['stocznie']) as $st) {
            $ceny[$st] = ttd_cena_rynkowa($kod, $st, $d); // cena na dziś: zależy od liczby statków w galaktyce
            if ($d) $dni[$st] = ttd_dni_zamowienia($d, $st, $kod);
        }
        // na_placu: sztuki do kupienia od ręki; dni_budowy: czas zamówienia; skup_kr: za tyle stocznie odkupią statek
        $k += ['na_placu' => (object) ($plac[$kod] ?? []), 'dni_budowy' => (object) $dni, 'skup_kr' => ttd_cena_skupu($kod)];
        $k['stocznie'] = $ceny; // dla mapy: stocznia => cena w kr
        $w[] = ['kod' => $kod] + $k + ['dostepny' => $rok >= $k['od_roku']];
    }
    return $w;
}

// Firma, którą gracz założył w tym świecie (jedna na świat).
function ttd_firma_zalozyciela(string $uid): ?array
{
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        if (($f['dane']['ttd']['zalozyciel'] ?? '') === $uid) return $f;
    }
    return null;
}

// Statki na start (tylko instancje, raz na firmę). Firma założona wcześniej dostaje je przy otwarciu panelu firmy.
function ttd_statki_startowe(string $uid): void
{
    if (instancja_kod() === null) return;
    $f = ttd_firma_zalozyciela($uid);
    if (!$f || !empty($f['dane']['ttd']['statki_start'])) return;
    zmien('firmy', function (&$wszystko) use ($uid) {
        foreach ($wszystko['firmy'] as &$f) {
            if (($f['dane']['ttd']['zalozyciel'] ?? '') !== $uid || !empty($f['dane']['ttd']['statki_start'])) continue;
            for ($i = 1; $i <= TTD_START_STATKI; $i++) $f['dane']['flota'][] = ttd_statek_nowy(TTD_START_KLASA, "YT-1300 nr {$i}", (string) ($f['dane']['ttd']['siedziba'] ?? 'Corellia'), 0, czas_teraz());
            $f['dane']['ttd']['statki_start'] = true;
            return;
        }
    }, firmy_puste());
}

// Scenariusze startu (tylko instancje): kod => [tytul, profil, historia, stocznia, planety, od, flota].
function ttd_scenariusze(): array
{
    static $w = null;
    return $w ??= require __DIR__ . '/ttd_scenariusze.php';
}

// Gotówka scenariusza: tyle, ile brakuje flocie do TTD_START_WARTOSC.
function ttd_scenariusz_kasa(array $s): int
{
    return max(0, TTD_START_WARTOSC - (int) array_sum(array_map(fn($x) => ttd_klasy()[$x[0]]['cena_kr'], $s['flota'])));
}

// Dla formularza zakładania firmy. Siedziba może być dowolna: historia wyznacza tylko flotę i gotówkę.
function ttd_scenariusze_stan(): array
{
    $w = [];
    foreach (ttd_scenariusze() as $kod => $s) {
        $w[] = ['kod' => $kod, 'tytul' => $s['tytul'], 'profil' => $s['profil'], 'historia' => $s['historia'], 'stocznia' => $s['stocznia'], 'planety' => $s['planety'],
            'gotowka' => ttd_scenariusz_kasa($s), 'flota' => array_map(fn($x) => ['klasa' => $x[0], 'nazwa' => $x[1]], $s['flota'])];
    }
    return $w;
}

// Wykorzystany kredyt firmy: z księgi, a przed jej otwarciem z dokumentu firmy. $konto: wiersz bank_konta(), jeśli już jest.
function ttd_kredyt_stan(array $f, ?array $konto = null): int
{
    if (!bank_ksiega()) return (int) ($f['dane']['ttd']['kredyt'] ?? 0);
    $klucz = 'f:' . $f['id'];
    return (int) (($konto ?? bank_konta([$klucz])[$klucz] ?? [])['kredyt'] ?? 0);
}

// Warunki kredytu dla paneli. Po otwarciu księgi limit zależy od majątku i każda firma ma własny (kredyt_limit w ttd_firmy_stan).
function ttd_kredyt_warunki(): array
{
    $w = ['start' => TTD_KREDYT_START, 'maks' => TTD_KREDYT_MAKS, 'krok' => TTD_KREDYT_KROK, 'procent_rok' => TTD_KREDYT_PROCENT_ROK, 'od_majatku' => false];
    if (bank_ksiega()) $w = ['maks' => (int) gosp_oplata('limit_kredytu_max', 5e7), 'procent_rok' => 100 * gosp_oplata('kredyt_stopa', 0.04), 'od_majatku' => true] + $w;
    return $w;
}

// Stan firm gracza dla mapy: rachunek, kredyt, flota.
function ttd_firmy_stan(array $u): array
{
    $firmy = ttd_moje_firmy($u);
    $konta = bank_konta(array_map(fn($id) => 'f:' . $id, array_keys($firmy)));
    $magazyny = [];
    foreach (ttd_magazyny_wczytaj(array_keys($firmy)) as $m) $magazyny[$m['firma_id']][] = ['planeta' => $m['planeta'], 'pojemnosc_t' => $m['pojemnosc_t'], 'zajete_t' => round(ttd_magazyn_zajete($m), 1)];
    $w = [];
    foreach ($firmy as $id => $f) {
        $konto = $konta['f:' . $id] ?? null;
        $w[] = ['id' => $id, 'nazwa' => $f['nazwa'], 'profil' => $f['profil'], 'rola' => firma_rola($f, (string) $u['id']) ?? 'mg',
            'saldo' => (int) ($konto['saldo'] ?? 0), 'numer' => $konto['numer'] ?? null,
            'kredyt' => ttd_kredyt_stan($f, $konto ?? []), 'kredyt_limit' => bank_ksiega() ? $konto['limit'] ?? (int) gosp_oplata('limit_kredytu_min', 1e6) : TTD_KREDYT_MAKS,
            'srodki' => $konto['srodki'] ?? 0, 'zalegle' => $konto['zalegle'] ?? 0, 'siedziba' => $f['dane']['ttd']['siedziba'] ?? null, 'poczatek' => $f['dane']['ttd']['poczatek'] ?? null,
            'magazyny' => ttd_magazyny_dostepne() ? $magazyny[$id] ?? [] : null, // null: baza bez SQL 110
            'flota' => array_map(fn($s) => ['id' => (string) ($s['id'] ?? ''), 'nazwa' => (string) ($s['nazwa'] ?? ''), 'klasa' => $s['klasa'] ?? null,
                'ladownosc_t' => (float) ($s['ladownosc'] ?? 0), 'stan' => (string) ($s['stan'] ?? ''), 'planeta' => $s['planeta'] ?? null,
                'hipernaped' => $s['hipernaped'] ?? null, 'najem' => ttd_najety((string) ($s['id'] ?? ''))['klucz'] ?? null, 'dzialka' => ttd_dzialka_stan($s)], $f['dane']['flota'] ?? [])];
    }
    return $w;
}

// Zmiana w jednej firmie gracza (zarząd) wewnątrz zmien('firmy').
function ttd_zmien_firme(array $u, string $fid, callable $fn)
{
    if (!isset(ttd_moje_firmy($u)[$fid])) blad('Nie zarządzasz tą firmą.', 403);
    return zmien('firmy', function (&$wszystko) use ($fid, $fn) {
        foreach ($wszystko['firmy'] as &$f) if ((string) $f['id'] === $fid) return $fn($f);
        blad('Nie ma takiej firmy.', 404);
    }, firmy_puste());
}

function obsluz_ttd_firmy(string $akcja, bool $post): void
{
    switch ($akcja) {
        case 'ttd_firmy':
            $u = wymagaj_logowania();
            ttd_rozlicz();
            ttd_statki_startowe((string) $u['id']);
            odpowiedz(['firmy' => ttd_firmy_stan($u), 'zalozona' => (bool) ttd_firma_zalozyciela((string) $u['id']), 'rok' => ttd_rok(),
                'katalog' => ttd_katalog(), 'stocznie' => TTD_STOCZNIE, 'swiat' => ttd_swiat_stan((string) (array_key_first(ttd_moje_firmy($u)) ?? '')),
                'statki_start' => instancja_kod() === null ? 0 : TTD_START_STATKI, 'kredyt' => ttd_kredyt_warunki()]
                + (instancja_kod() === null || ttd_firma_zalozyciela((string) $u['id']) ? [] : ['scenariusze' => ttd_scenariusze_stan()]));

        case 'ttd_firma_zaloz':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $uid = (string) $u['id'];
            $nazwa = mb_substr(trim((string) (wejscie()['nazwa'] ?? '')), 0, 80);
            if (mb_strlen($nazwa) < 3) blad('Podaj nazwę firmy (co najmniej 3 znaki).');
            $siedziba = ttd_planeta((string) (wejscie()['siedziba'] ?? ''), $u);
            // Scenariusz startu (tylko instancje): flota i gotówka z historii zamiast pięciu YT-1300.
            $kod = instancja_kod() === null ? '' : (string) (wejscie()['scenariusz'] ?? '');
            $scen = $kod === '' ? null : (ttd_scenariusze()[$kod] ?? blad('Nie ma takiej historii. Wybierz inną.'));
            $fid = zmien('firmy', function (&$wszystko) use ($uid, $nazwa, $siedziba, $kod, $scen) {
                foreach ($wszystko['firmy'] as $f) {
                    if (($f['dane']['ttd']['zalozyciel'] ?? '') === $uid) blad('W tym świecie masz już firmę przewozową: ' . $f['nazwa'] . '.');
                    if (mb_strtolower((string) $f['nazwa']) === mb_strtolower($nazwa)) blad('Firma o tej nazwie już istnieje.');
                }
                $nowa = ['id' => id(), 'nazwa' => $nazwa, 'profil' => 'transport', 'czlonkowie' => [['uid' => $uid, 'rola' => 'wlasciciel']],
                    'dane' => firma_dane_puste('transport') + ['ttd' => ['zalozyciel' => $uid, 'zalozono' => czas_teraz(),
                        'siedziba' => $siedziba['nazwa'], 'kredyt' => TTD_KREDYT_START, 'skala' => TTD_SKALA]]];
                if ($scen) {
                    foreach ($scen['flota'] as [$klasa, $statek]) $nowa['dane']['flota'][] = ttd_statek_nowy($klasa, $statek, (string) $siedziba['nazwa'], 0, czas_teraz());
                    $nowa['dane']['ttd'] += ['statki_start' => true, 'scenariusz' => $kod, 'poczatek' => $scen['tytul']];
                }
                $wszystko['firmy'][] = $nowa;
                return $nowa['id'];
            }, firmy_puste());
            $klucz = 'f:' . $fid;
            ttd_statki_startowe($uid); // przed kredytem: statki na start podnoszą limit
            if (bank_ksiega()) ksiega_kredyt_otworz($klucz, $nazwa, TTD_KREDYT_START);
            else zmien('bank', fn(&$bank) => bank_uznaj($bank, $klucz, TTD_KREDYT_START, 'Bank Galaktyczny', 'Kredyt startowy firmy', bank_wlasciciele()), bank_pusty());
            if ($scen && ($kasa = ttd_scenariusz_kasa($scen)) > 0) {
                bank_zmien(fn(&$bank) => bank_uznaj($bank, $klucz, $kasa, $scen['od'], 'Kasa na start: ' . $scen['tytul'], bank_wlasciciele(), ['swiat' => 'mg', 'rodzaj' => 'kapital', 'op' => 'start:kasa:' . $fid]));
            }
            // Economy 2.0: właściciel i firma w rejestrze podmiotów. Firma już działa, więc błąd tu jej nie cofa:
            // brakujący wiersz założy pierwsza czynność gospodarcza.
            try {
                gosp_wymagaj('gosp_rdzen');
                if (gosp2_dostepna()) { gosp_podmiot_gracza($u); gosp_podmiot_firmy((string) $fid); }
            } catch (Throwable $e) { dziennik_bledow('gosp_podmiot: ' . $e->getMessage()); }
            odpowiedz(['ok' => true, 'id' => $fid, 'firmy' => ttd_firmy_stan($u)]);

        case 'ttd_kredyt':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $fid = (string) (wejscie()['firma_id'] ?? '');
            $zmiana = (int) (wejscie()['zmiana'] ?? 0);
            if ($zmiana === 0 || $zmiana % TTD_KREDYT_KROK !== 0) blad('Kredyt zmienia się o wielokrotność 100 tys. kr.');
            // Bank i firma to osobne zapisy (zmien() nie zagnieżdża transakcji): najpierw sprawdzenie limitu,
            // potem rachunek, na końcu stan kredytu w firmie.
            $f = ttd_moje_firmy($u)[$fid] ?? null;
            if (!$f) blad('Nie zarządzasz tą firmą.', 403);
            if (bank_ksiega()) {
                // Brak linii: firma nie powstała w transporcie (linia bez wypłaty) albo jej założenie przerwało się przed kredytem startowym.
                if (!isset(bank_konta(['f:' . $fid])['f:' . $fid]['limit'])) ksiega_kredyt_otworz('f:' . $fid, (string) $f['nazwa'], isset($f['dane']['ttd']) ? TTD_KREDYT_START : 0);
                if ($odmowa = ksiega_kredyt_zmien('f:' . $fid, $zmiana, (string) $f['nazwa'])) blad($odmowa);
                odpowiedz(['ok' => true, 'firmy' => ttd_firmy_stan($u)]);
            }
            $nowy = (int) ($f['dane']['ttd']['kredyt'] ?? 0) + $zmiana;
            if ($nowy > TTD_KREDYT_MAKS) blad('Bank nie pożyczy więcej: limit to ' . number_format(TTD_KREDYT_MAKS, 0, ',', ' ') . ' kr.');
            if ($nowy < 0) blad('Nie możesz spłacić więcej, niż wynosi kredyt.');
            $klucz = 'f:' . $fid;
            $nazwy = bank_wlasciciele();
            if ($zmiana > 0) {
                zmien('bank', fn(&$bank) => bank_uznaj($bank, $klucz, $zmiana, 'Bank Galaktyczny', 'Kredyt: wypłata transzy', $nazwy), bank_pusty());
            } else {
                $wynik = zmien('bank', fn(&$bank) => bank_obciaz($bank, $klucz, -$zmiana, 'Bank Galaktyczny', 'Kredyt: spłata', $nazwy), bank_pusty());
                if ($wynik !== 'ok') blad('Na rachunku firmy brakuje środków na spłatę.');
            }
            ttd_zmien_firme($u, $fid, function (&$f) use ($zmiana) {
                $f['dane']['ttd']['kredyt'] = (int) ($f['dane']['ttd']['kredyt'] ?? 0) + $zmiana;
            });
            odpowiedz(['ok' => true, 'firmy' => ttd_firmy_stan($u)]);

        case 'ttd_statek_kup':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $w = wejscie();
            $fid = (string) ($w['firma_id'] ?? '');
            $kod = (string) ($w['klasa'] ?? '');
            $klasa = ttd_klasy()[$kod] ?? null;
            if (!$klasa) blad('Nie ma takiego statku w katalogu.', 404);
            if (!empty($klasa['wycofany'])) blad('Stocznie nie sprzedają już tego statku.');
            if (ttd_rok() < $klasa['od_roku']) blad('Stocznie sprzedają ten statek dopiero od roku ' . $klasa['od_roku'] . '.');
            $stocznia = ttd_planeta((string) ($w['stocznia'] ?? ''), $u);
            if (!in_array($stocznia['nazwa'], TTD_STOCZNIE, true)) blad('Na tej planecie nie ma stoczni sprzedającej statki.');
            ttd_rozlicz();
            if (!ttd_swiat()) blad('Rynek statków jeszcze nie działa. Spróbuj za chwilę.');
            $cena = ttd_cena_rynkowa($kod, $stocznia['nazwa']);
            $zamow = !empty($w['zamow']);
            if ($cena === null) blad('Stocznia ' . $stocznia['nazwa'] . ' nie sprzedaje tego statku. Kupisz go tu: ' . implode(', ', array_keys($klasa['stocznie'])) . '.');
            $nazwa = mb_substr(trim((string) ($w['nazwa'] ?? '')), 0, 80) ?: $klasa['nazwa'];
            if (!isset(ttd_moje_firmy($u)[$fid])) blad('Nie zarządzasz tą firmą.', 403);
            // Najpierw zapłata (osobny zapis banku), potem statek we flocie; gdyby zapis floty się nie udał — zwrot.
            $klucz = 'f:' . $fid;
            $nazwy = bank_wlasciciele();
            $wynik = bank_zmien(fn(&$bank) => bank_obciaz($bank, $klucz, $cena, 'Stocznia ' . $stocznia['nazwa'],
                ($zamow ? 'Zamówienie statku: ' : 'Zakup statku: ') . $klasa['nazwa'], $nazwy, ['tryb' => 'zakup', 'rodzaj' => 'inwestycja']));
            if ($wynik !== 'ok') blad('Na rachunku firmy brakuje środków (cena: ' . number_format($cena, 0, ',', ' ') . ' kr). Weź kredyt.');
            $s = ttd_statek_nowy($kod, $nazwa, $stocznia['nazwa'], $cena, czas_teraz());
            $zwrot = fn() => bank_zmien(fn(&$bank) => bank_uznaj($bank, $klucz, $cena, 'Stocznia ' . $stocznia['nazwa'], 'Zwrot: zakup nieudany', $nazwy, ['rodzaj' => 'zwrot']));
            try {
                $r = ttd_statek_z_rynku($kod, $stocznia['nazwa'], $fid, $nazwa, $cena, $zamow);
            } catch (Throwable $e) { $zwrot(); throw $e; }
            if (!$r['ok']) { $zwrot(); blad('Na placu stoczni ' . $stocznia['nazwa'] . ' nie ma teraz tego statku. Zamów budowę.'); }
            if ($zamow) odpowiedz(['ok' => true, 'zamowiono' => true, 'dni' => $r['dni'], 'nazwa' => $nazwa, 'firmy' => ttd_firmy_stan($u)]);
            try {
                ttd_zmien_firme($u, $fid, function (&$f) use ($s) { $f['dane']['flota'][] = $s; });
            } catch (Throwable $e) {
                $zwrot();
                throw $e;
            }
            odpowiedz(['ok' => true, 'statek' => $s, 'firmy' => ttd_firmy_stan($u)]);
    }
}

// ---------- etap 2: kursy w czasie świata, rynek z zapasami, koszty firm ----------
//
// Cykl trasy (sekundy świata od start_s): załadunek na A → lot A → B (lot_s) → rozładunek na B → powrót pusty.
// Z ładunkiem powrotnym (p_towar, migracja 121) cykl ma dwie nogi, każda rozliczana przy swoim rozładunku:
//   noga 0: załadunek na A → lot → rozładunek na B (start_s + ladunek_s + lot_s + rozladunek_s),
//   noga 1: załadunek na B → lot → rozładunek na A (start_s + obieg_s); potem od razu następny cykl.
// Kolumna noga mówi, która noga czeka na rozliczenie; start_s przez cały cykl się nie zmienia.
// Kurs rozlicza się w chwili końca rozładunku. Pierwszy cykl zaczyna się po dolocie statku na A (ze stoczni albo
// z poprzedniego miejsca). Rozliczanie jest leniwe (bez crona): przy każdym odczycie mapy, tras albo firm,
// w jednej transakcji z blokadą tras (FOR UPDATE), więc dwa żądania naraz nie rozliczą kursu dwa razy.
//   handel — firma kupuje ładunek na A po cenie lokalnej (z zapasem) i sprzedaje na B; brak środków wstrzymuje trasę.
//   fracht — nadawcy płacą opłatę tranzytową, jeśli nie przekracza 60% różnicy cen B − A; inaczej statek leci pusty.
// Zapasy (Patrician): dostawa podnosi zapas na B (cena spada), zakup drenuje A (cena rośnie); zapas wygasa
// z półokresem 2 dni świata. Utrzymanie statków i odsetki kredytu schodzą z rachunku w czasie świata — saldo może
// zejść poniżej zera (jak w OpenTTD).

const TTD_LADUNEK_S = 10800;            // załadunek i rozładunek: po 3 h świata
const TTD_ZAPAS_POLOKRES_S = 172800;    // zapas wygasa o połowę co 2 dni świata
const TTD_FRACHT_UDZIAL = 0.6;          // nadawca odda przewoźnikowi najwyżej 60% różnicy cen
const TTD_KURSOW_NA_RAZ = 300;          // tyle kursów rozlicza jedno żądanie (reszta przy następnym)
const TTD_DNI_ROKU = 368;

function ttd_etap2(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT tryb, cykle_od_startu FROM ttd_trasy LIMIT 0'); polaczenie_bazy()->query('SELECT 1 FROM ttd_zapasy LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Przepisy Imperium: cła, dotacje, licencje i blokady (api/gosp_polityka.php, migracja 188). Wczytuje moduł, gdy baza jest gotowa.
function ttd_polityka(): bool
{
    if (!tabela_sql_dostepna('gosp_przepisy') || !ttd_kol_zatrzymaj()) return false;
    gosp_wymagaj('gosp_polityka');
    return true;
}

// Statek stoi z ładunkiem w porcie docelowym przez blokadę planety (a nie dlatego, że odbiorcy nie płacą).
function ttd_czeka_blokada(array $t): bool
{
    if (($t['zatrzymaj_po'] ?? null) !== 'zaplata' || !ttd_polityka()) return false;
    $port = !empty($t['noga']) && ttd_powrot($t) ? $t['a_nazwa'] ?? $t['a'] : $t['b_nazwa'] ?? $t['b'];
    return pol_blokada((string) $port, czas_teraz()) !== null;
}

function ttd_odl(array $a, array $b): float
{
    return hypot((float) $b['x'] - (float) $a['x'], (float) $b['y'] - (float) $a['y']);
}

// Lot A → B: wznoszenie i dolot po 1,5 h (Pilotaż kapitana skraca) + skok 3 h + 1 h na 150 pc, najwyżej 40 h,
// dla hipernapędu klasy 2 (Astronawigacja skraca).
function ttd_czasy(float $pc, float $hipernaped, ?array $bonusy = null): array
{
    $b = $bonusy ?? ttd_bonusy(null);
    $skok = min(40, 3 + $pc / 150) * ($hipernaped / 2) * $b['skok'];
    return ['lot_s' => (int) round((2 * 1.5 * $b['wzlot'] + $skok) * 3600), 'skok_s' => (int) round($skok * 3600)];
}

// Pełny cykl kursu: lot A → B, postój w porcie (3 h, Przywództwo kapitana skraca) i obieg = 2 loty + 2 postoje.
function ttd_czasy_kursu(float $pc, float $hipernaped, ?array $bonusy = null): array
{
    $b = $bonusy ?? ttd_bonusy(null);
    $cz = ttd_czasy($pc, $hipernaped, $b);
    $cz['ladunek_s'] = (int) round(TTD_LADUNEK_S * ($b['ladunek'] ?? 1));
    $cz['obieg_s'] = 2 * $cz['lot_s'] + 2 * $cz['ladunek_s'];
    return $cz;
}

// Jakość portu planety 1–5 z tego, co wie baza: najlepszy hangar (budynki_hangar.jakosc), liczba lądowisk
// (lokalizacje typu ladowisko), urbanizacja (planety_gry) i dobowy obrót towarów (gosp_rynek). Coruscant — 5.
function ttd_port_jakosc(string $planeta): int
{
    static $pamiec = [];
    $k = mb_strtolower($planeta);
    if (isset($pamiec[$k])) return $pamiec[$k];
    $j = 1;
    $db = polaczenie_bazy();
    try {
        $q = $db->prepare('SELECT p.id, g.urbanizacja FROM mapa_planety p LEFT JOIN planety_gry g ON g.planeta_id = p.id WHERE p.nazwa = ? LIMIT 1');
        $q->execute([$planeta]);
        $p = $q->fetch(PDO::FETCH_ASSOC);
        if ($p) {
            $j = max($j, ['niska' => 2, 'wysoka' => 3][$p['urbanizacja'] ?? ''] ?? 1);
            $q = $db->prepare("SELECT COUNT(*) FROM lokalizacje WHERE planeta_id = ? AND typ = 'ladowisko' AND status = 'aktywna'");
            $q->execute([(int) $p['id']]);
            $n = (int) $q->fetchColumn();
            $j = max($j, $n >= 6 ? 4 : ($n >= 3 ? 3 : ($n >= 1 ? 2 : 1)));
            try {
                $q = $db->prepare('SELECT MAX(h.jakosc) FROM budynki_hangar h JOIN lokalizacje l ON l.id = h.lokalizacja_id WHERE l.planeta_id = ?');
                $q->execute([(int) $p['id']]);
                $j = max($j, (int) $q->fetchColumn());
            } catch (Throwable $e) { /* bez tabeli hangarów */ }
        }
        $q = $db->prepare("SELECT COALESCE(SUM(produkcja_t_doba + zuzycie_t_doba), 0) FROM gosp_rynek WHERE planeta = ? AND obieg = 'oficjalny_hurt'");
        $q->execute([$planeta]);
        $obrot = (float) $q->fetchColumn();
        $j = max($j, $obrot >= 50e6 ? 5 : ($obrot >= 10e6 ? 4 : ($obrot >= 2e6 ? 3 : ($obrot >= 2e5 ? 2 : 1))));
    } catch (Throwable $e) { /* brak danych — port prowincjonalny */ }
    return $pamiec[$k] = max(1, min(5, $j));
}

const TTD_PORT_TEMPO = [1 => 0.4, 2 => 0.6, 3 => 0.8, 4 => 1.0, 5 => 1.25];   // mnożnik przeładunku wg jakości portu
const TTD_PORT_ODPRAWA = [1 => 1.6, 2 => 1.3, 3 => 1.0, 4 => 0.8, 5 => 0.6];  // mnożnik 30-minutowej odprawy

// Magazyny planety dla towaru: ile leży od ręki (ok. 2 doby produkcji ± zapas po dostawach i zakupach)
// i jak szybko produkcja uzupełnia braki (t/dobę).
function ttd_magazyn(string $planeta, string $towar, int $t): array
{
    $r = ttd_rynek($planeta, $towar);
    $zapas = ttd_zapas($planeta, $towar, $t);
    $baza = $r['prod'] > 0 ? 2 * $r['prod'] : 0.5 * $r['obrot'];
    return ['dostepne_t' => max(0.0, $baza + $zapas), 'uzupelnianie_t_doba' => max($r['prod'], 0.1 * $r['obrot'], 0.05 * $r['prog'])];
}

// Czas w porcie: odprawa + przeładunek (tonaż / wydajność klasy statku × jakość portu), przy załadunku także
// czekanie na brakujący towar (najwyżej 30 dni). Przywództwo kapitana skraca odprawę i przeładunek.
function ttd_czas_portu(string $planeta, string $towar, float $ilosc, float $tempo_t_h, array $b, int $t, bool $zaladunek, bool $wlasny = false): array
{
    $j = ttd_port_jakosc($planeta);
    $przeladunek = max(0, $ilosc) / max(1, $tempo_t_h * TTD_PORT_TEMPO[$j]) * 3600;
    $czekanie = 0;
    $dostepne = null;
    if ($zaladunek && !$wlasny) { // towar z własnego zakładu nie czeka na magazyny planety
        $m = ttd_magazyn($planeta, $towar, $t);
        $dostepne = $m['dostepne_t'];
        $czekanie = min(30 * 86400, max(0, $ilosc - $dostepne) / $m['uzupelnianie_t_doba'] * 86400);
    }
    return ['s' => (int) round((1800 * TTD_PORT_ODPRAWA[$j] + $przeladunek) * $b['ladunek'] + $czekanie),
        'jakosc' => $j, 'czekanie_s' => (int) round($czekanie), 'dostepne_t' => $dostepne];
}

// Wydajność przeładunku statku (t/h) z klasy w katalogu.
function ttd_tempo_ladowania(?array $statek): float
{
    return (float) (ttd_klasy()[$statek['klasa'] ?? '']['ladowanie_t_h'] ?? 10000);
}

function ttd_kol_zatrzymaj(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT zatrzymaj_po, zatrzymaj_od_s FROM ttd_trasy LIMIT 0'); $jest = true; } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function ttd_kol_powrot(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            polaczenie_bazy()->query('SELECT p_towar, p_ladunek_s, noga FROM ttd_trasy LIMIT 0');
            polaczenie_bazy()->query('SELECT powrot, towar FROM ttd_kursy LIMIT 0');
            $jest = true;
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Tryb 'zaklad' (migracja 176): rozładunek do magazynu własnego zakładu zamiast sprzedaży.
function ttd_kol_zaklad(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            $r = polaczenie_bazy()->query("SHOW COLUMNS FROM ttd_trasy LIKE 'p_tryb'")->fetch(PDO::FETCH_ASSOC);
            $jest = $r && str_contains((string) ($r['Type'] ?? ''), "'zaklad'");
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Tryb 'kontrakt' (migracja 180): rozładunek do kontraktu Imperialnego na planecie docelowej (api/kontrakty.php).
function ttd_kol_kontrakt(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            $r = polaczenie_bazy()->query("SHOW COLUMNS FROM ttd_trasy LIKE 'p_tryb'")->fetch(PDO::FETCH_ASSOC);
            $jest = $r && str_contains((string) ($r['Type'] ?? ''), "'kontrakt'") && tabela_sql_dostepna('gosp_kontrakty_dostawy');
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Czy firma ma na planecie czynny zakład, który używa towaru.
function ttd_jest_odbiorca(string $fid, int $planeta, string $towar): bool
{
    gosp_wymagaj('zaklady_silnik');
    if (!zaklady_dostepne()) return false;
    foreach (zak_wczytaj("status = 'czynny' AND firma_id = ? AND planeta_id = ?", [$fid, $planeta]) as $z) if ((zak_surowce($z)[$towar] ?? 0.0) > 0) return true;
    return false;
}

// Załadunek z magazynu własnego zakładu (migracja 177).
function ttd_kol_zrodlo(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT z_zakladu, p_z_zakladu FROM ttd_trasy LIMIT 0'); $jest = true; } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Czy firma ma na planecie zakład, który wydaje towar na statek.
function ttd_jest_dostawca(string $fid, int $planeta, string $towar): bool
{
    gosp_wymagaj('zaklady_silnik');
    return zaklady_dostepne() && zak_wlasny_towar(zak_wczytaj("status IN ('czynny','wyczerpany') AND firma_id = ? AND planeta_id = ?", [$fid, $planeta]), $fid, $planeta, $towar) !== null;
}

// Czy trasa bierze ładunek w drodze powrotnej.
function ttd_powrot(array $t): bool
{
    return ($t['p_towar'] ?? null) !== null && $t['p_towar'] !== '' && (float) ($t['p_ilosc_t'] ?? 0) > 0;
}

// Noga trasy jako osobny przewóz z A do B: 0 — trasa bez zmian, 1 — powrót (zamienione planety, ładunek powrotny).
function ttd_noga(array $t, int $noga): array
{
    if (!$noga) return $t;
    return ['a_nazwa' => $t['b_nazwa'], 'b_nazwa' => $t['a_nazwa'], 'ax' => $t['bx'] ?? null, 'ay' => $t['by_'] ?? null, 'bx' => $t['ax'] ?? null, 'by_' => $t['ay'] ?? null,
        'towar' => $t['p_towar'] ?? null, 'ilosc_t' => $t['p_ilosc_t'] ?? 0, 'tryb' => $t['p_tryb'] ?? 'handel', 'oplata_kr_t' => $t['p_oplata_kr_t'] ?? 0,
        'z_zakladu' => $t['p_z_zakladu'] ?? 0] + $t;
}

// Ceny przewozu w chwili $t: kupno na A, sprzedaż na B (w handlu z Negocjacjami kapitana) i najwyższa opłata frachtu.
function ttd_ceny_nogi(array $n, array $bon, int $t): array
{
    // Cena średnia całego ładunku: kupowanie podnosi ją w trakcie załadunku, sprzedaż obniża — stąd pół ładunku.
    $pol = max(0, (float) ($n['ilosc_t'] ?? 0)) / 2;
    $cA = ttd_cena(ttd_rynek((string) $n['a_nazwa'], (string) $n['towar'], $t), ttd_zapas((string) $n['a_nazwa'], (string) $n['towar'], $t) - $pol);
    $cB = ttd_cena(ttd_rynek((string) $n['b_nazwa'], (string) $n['towar'], $t), ttd_zapas((string) $n['b_nazwa'], (string) $n['towar'], $t) + $pol);
    $maks = round((TTD_FRACHT_UDZIAL + $bon['fracht']) * max(0, $cB - $cA), 2);
    if ($n['tryb'] !== 'fracht') $cB = round($cB + $bon['cena'] * max(0, $cB - $cA), 2);
    return ['a' => $cA, 'b' => $cB, 'maks' => $maks];
}

// Dopisek do UPDATE ttd_trasy: czasy portów ładunku powrotnego z ttd_czasy_cyklu (bez migracji 121 — pusty).
function ttd_sql_powrot(array $cz): string
{
    return ttd_kol_powrot() ? ', p_ladunek_s = ' . (int) ($cz['p_ladunek_s'] ?? 0) . ', p_rozladunek_s = ' . (int) ($cz['p_rozladunek_s'] ?? 0) : '';
}

// Komunikat trasy w dwóch częściach [tam, powrót] i z powrotem w jeden tekst: rozliczenie jednej nogi nie kasuje
// komunikatu drugiej (inaczej ten sam problem wracałby jako nowe powiadomienie w każdym cyklu).
function ttd_komunikaty(?string $k): array
{
    $cz = explode('Powrót: ', (string) $k, 2);
    return [trim($cz[0]) ?: null, isset($cz[1]) ? (trim($cz[1]) ?: null) : null];
}

function ttd_komunikat(array $k): ?string
{
    $w = trim((string) ($k[0] ?? '') . (empty($k[1]) ? '' : ' Powrót: ' . $k[1]));
    return $w === '' ? null : mb_substr($w, 0, 255);
}

function ttd_kol_rozladunek(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT ladunek_s, rozladunek_s FROM ttd_trasy LIMIT 0'); $jest = true; } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Czasy jednego cyklu kursu, który zaczyna się w chwili $S (start załadunku na A):
//   lot_s       — lot A → B (i powrót), z napędem statku i bonusami kapitana;
//   ladunek_s   — port A: odprawa + przeładunek (klasa statku × jakość portu) + czekanie na towar, którego brakuje
//                 w magazynach A w chwili $S (produkcja dorabia resztę);
//   rozladunek_s — port B: odprawa + przeładunek (jakość portu B);
//   p_ladunek_s, p_rozladunek_s — ładunek powrotny (załadunek na B, rozładunek na A); 0, gdy statek wraca pusty;
//   obieg_s     — cały cykl: oba loty i wszystkie postoje w portach.
// $t: trasa z a_nazwa, b_nazwa, ax, ay, bx, by_, towar, ilosc_t. Bez kolumn z SQL/011 — dawne stałe 3 h w każdym porcie.
function ttd_czasy_cyklu(array $t, ?array $statek, ?array $bonusy, int $S): array
{
    $b = $bonusy ?? ttd_bonusy(null);
    $lot = ttd_czasy(ttd_odl(['x' => $t['ax'], 'y' => $t['ay']], ['x' => $t['bx'], 'y' => $t['by_']]), (float) ($statek['hipernaped'] ?? 2), $b)['lot_s'];
    if (!ttd_kol_rozladunek()) {
        return ['lot_s' => $lot, 'ladunek_s' => TTD_LADUNEK_S, 'rozladunek_s' => TTD_LADUNEK_S, 'obieg_s' => 2 * $lot + 2 * TTD_LADUNEK_S,
            'jakosc_a' => null, 'jakosc_b' => null, 'czekanie_s' => 0, 'dostepne_t' => null];
    }
    $tempo = ttd_tempo_ladowania($statek);
    $ilosc = (float) $t['ilosc_t'];
    $pa = ttd_czas_portu((string) $t['a_nazwa'], (string) $t['towar'], $ilosc, $tempo, $b, $S, true, !empty($t['z_zakladu']));
    $pb = ttd_czas_portu((string) $t['b_nazwa'], (string) $t['towar'], $ilosc, $tempo, $b, $S, false);
    $w = ['lot_s' => $lot, 'ladunek_s' => max(60, $pa['s']), 'rozladunek_s' => max(60, $pb['s']), 'obieg_s' => 2 * $lot + max(60, $pa['s']) + max(60, $pb['s']),
        'jakosc_a' => $pa['jakosc'], 'jakosc_b' => $pb['jakosc'], 'czekanie_s' => $pa['czekanie_s'], 'dostepne_t' => $pa['dostepne_t'],
        'p_ladunek_s' => 0, 'p_rozladunek_s' => 0, 'p_czekanie_s' => 0, 'p_dostepne_t' => null];
    if (ttd_powrot($t)) {
        // Ładunek powrotny: załadunek na B zaraz po rozładunku (magazyn B w tej chwili), rozładunek na A.
        $n = ttd_noga($t, 1);
        $x = $S + $w['ladunek_s'] + $lot + $w['rozladunek_s'];
        $qb = ttd_czas_portu((string) $n['a_nazwa'], (string) $n['towar'], (float) $n['ilosc_t'], $tempo, $b, $x, true, !empty($n['z_zakladu']));
        $qa = ttd_czas_portu((string) $n['b_nazwa'], (string) $n['towar'], (float) $n['ilosc_t'], $tempo, $b, $x, false);
        $w['p_ladunek_s'] = max(60, $qb['s']);
        $w['p_rozladunek_s'] = max(60, $qa['s']);
        $w['p_czekanie_s'] = $qb['czekanie_s'];
        $w['p_dostepne_t'] = $qb['dostepne_t'];
        $w['obieg_s'] += $w['p_ladunek_s'] + $w['p_rozladunek_s'];
    }
    return $w;
}

// Trasa z współrzędnymi planet (do ttd_czasy_cyklu).
function ttd_trasa_pelna(int $id): ?array
{
    $q = polaczenie_bazy()->prepare('SELECT t.*, pa.nazwa AS a_nazwa, pa.x AS ax, pa.y AS ay, pb.nazwa AS b_nazwa, pb.x AS bx, pb.y AS by_ FROM ttd_trasy t
        JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b WHERE t.id = ?');
    $q->execute([$id]);
    return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}

// Rynek planety dla towaru: cena lokalna, dobowa produkcja, zużycie i obrót. Rozwój planety (ttd_rozwoj) powiększa
// produkcję i zużycie — większe magazyny i chłonniejszy rynek. Bez wiersza rynku — cena bazowa, mały obrót.
// Cenę porusza też kurs towaru na giełdzie CDEX w dniu chwili $t ('kurs', api/gielda.php: gielda_mnoznik_towaru).
// Wydarzenia gospodarcze i korekty MG (ttd_rynek_mnozniki) mnożą cenę, produkcję i zużycie; bez nich ceny są takie jak dawniej.
function ttd_rynek(string $planeta, string $towar, ?int $t = null): array
{
    $r = ttd_rynek_bazowy($planeta, $towar);
    $m = 1 + ttd_rozwoj($planeta);
    $kurs = gielda_mnoznik_towaru($towar, $t);
    $g = ttd_rynek_mnozniki($planeta, $towar, $t);
    if ($g) {
        $r['prod'] *= $g['podaz'];
        $r['zuz'] *= $g['popyt'];
        $r['obrot'] = $r['prod'] + $r['zuz'];
    }
    return ttd_rynek_ceny($r['baza'], $r['indeks'], $r['prod'], $r['zuz'], $kurs * ($g['cena'] ?? 1.0), ttd_premia_stoczni($planeta, $towar) - (empty($r['wlasne']) ? 0.0 : TTD_WLASNE_TANIEJ))
        + ['kurs' => $kurs, 'prog' => $r['prog'], 'obrot' => $r['obrot'] * $m, 'prod' => $r['prod'] * $m, 'zuz' => $r['zuz'] * $m];
}

// Wydarzenia i korekty MG z rynku planetarnego (api/rynek.php). Pusto przed importem SQL 091.
function ttd_rynek_mnozniki(string $planeta, string $towar, ?int $t = null): array
{
    if (!tabela_sql_dostepna('gosp_transakcje_rynku')) return [];
    gosp_wymagaj('rynek');
    return rynek_mnozniki($planeta, $towar, $t ?? czas_teraz());
}

// SKALA ZAROBKÓW. Miara: 17 000 kr za czarter Tatooine–Alderaan to dla lekkiego frachtowca bardzo dużo, zwykły kurs daje kilka tysięcy.
// Różnica cen między planetami to zapłata za przewóz, a nie procent ceny towaru: 'marza' (kr/t) rośnie wolniej niż cena bazowa.
// Eksporter sprzedaje o jedną marżę taniej, importer kupuje o jedną drożej, daleki od producentów (indeks ponad 1,3) — do dwóch.
// Gdy w galaktyce brakuje statków, marże są większe (ttd_niedobor_marza). $premia: stocznia bez metalu płaci za niego więcej.
// 'glebia' (t) — głębokość rynku: tyle ton dostawy albo zakupu przesuwa cenę o pół marży. Drogich towarów rynek bierze mało.
const TTD_MARZA = 0.071;
const TTD_MARZA_POTEGA = 0.57;
const TTD_GLEBIA_KR = 40000000;

function ttd_rynek_ceny(float $baza, float $indeks, float $prod, float $zuz, float $kurs, float $premia = 0.0): array
{
    $baza = max(1.0, $baza);
    $obrot = $prod + $zuz;
    $marza = TTD_MARZA * $baza ** TTD_MARZA_POTEGA * ttd_niedobor_marza();
    $poziom = $obrot > 0 ? ($zuz - $prod) / $obrot + max(0.0, min(1.0, $indeks - 1.3)) : 0.0;
    $poziom += $premia;
    $wielkosc = max(0.25, min(5.0, sqrt($obrot * $baza / 1e8)));
    return ['cena' => $baza * $kurs + $marza * $poziom, 'baza' => $baza * $kurs, 'marza' => $marza, 'poziom' => $poziom, 'glebia' => TTD_GLEBIA_KR / $baza * $wielkosc];
}

// Obieg rynku (gosp_rynek.obieg). Czarny rynek dostanie własny obieg i własne wiersze cen — wtedy podaje się go tutaj.
const TTD_OBIEG = 'oficjalny_hurt';
// Własne źródła: kopalnie na planetach zastrzeżonych. Osobny obieg, więc nie ma ich w danych publicznych, PKB ani u spółek
// NPC. Kupuje tam tylko ten, kto widzi planetę (ttd_planeta). Zakup to koszt wydobycia: o marżę taniej niż u eksportera.
const TTD_OBIEG_WLASNY = 'wlasne';
const TTD_WLASNE_TANIEJ = 1.0;

// Rynek własnych źródeł planety w układzie publ_rynek (dla osób, które widzą planetę).
function ttd_rynek_wlasny(string $planeta): array
{
    $q = polaczenie_bazy()->prepare('SELECT r.planeta, r.towar, t.nazwa, t.kategoria, t.cena_bazowa_kr_t FROM gosp_rynek r JOIN gosp_towary t ON t.kod = r.towar WHERE r.planeta = ? AND r.obieg = ? ORDER BY t.nazwa');
    $q->execute([$planeta, TTD_OBIEG_WLASNY]);
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $c = ttd_rynek((string) $r['planeta'], (string) $r['towar']);
        $w[] = ['planeta' => $r['planeta'], 'towar' => $r['towar'], 'towar_nazwa' => $r['nazwa'], 'kategoria' => $r['kategoria'],
            'produkcja_t_doba' => round($c['prod'], 1), 'zuzycie_t_doba' => round($c['zuz'], 1), 'cena_kr_t' => round($c['cena'], 2), 'marza_kr_t' => round($c['marza'], 3), 'glebia_t' => round($c['glebia'], 2),
            'cena_cdex_kr_t' => round((float) $r['cena_bazowa_kr_t'] * $c['kurs'], 2),
            'szacunek' => false, 'wartosc_produkcji_doba' => round($c['prod'] * $c['cena']), 'wartosc_pkb_doba' => 0, 'dostawy_24h' => ['npc' => 0, 'gracze' => 0]];
    }
    return $w;
}

const TTD_PROG_RYNKU_T = 2000.0; // najmniejszy „obrót” w cenie z zapasem; drogie towary mają własny (gosp_towary.prog_rynku_t)

function ttd_prog_rynku(string $towar): float
{
    static $w = null;
    if ($w === null) {
        $w = [];
        if (gielda_towary_powiazane()) $w = array_column(polaczenie_bazy()->query('SELECT kod, prog_rynku_t FROM gosp_towary WHERE prog_rynku_t > 0')->fetchAll(PDO::FETCH_ASSOC), 'prog_rynku_t', 'kod');
    }
    return (float) ($w[$towar] ?? TTD_PROG_RYNKU_T);
}

function ttd_rynek_bazowy(string $planeta, string $towar, string $obieg = TTD_OBIEG): array
{
    static $pamiec = [];
    $k = mb_strtolower($planeta) . '|' . $towar . '|' . $obieg;
    $prog = ttd_prog_rynku($towar);
    if (isset($pamiec[$k])) return $pamiec[$k];
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT cena_bazowa_kr_t FROM gosp_towary WHERE kod = ?');
    $q->execute([$towar]);
    $baza = max(1.0, (float) $q->fetchColumn());
    $q = $db->prepare("SELECT cena_kr_t, cena_indeks, produkcja_t_doba, zuzycie_t_doba FROM gosp_rynek WHERE planeta = ? AND towar = ? AND obieg = ?");
    $q->execute([$planeta, $towar, $obieg]);
    $r = $q->fetch(PDO::FETCH_ASSOC);
    if ($r && (float) $r['cena_kr_t'] > 0) return $pamiec[$k] = ['baza' => $baza, 'indeks' => (float) $r['cena_indeks'], 'obrot' => (float) $r['produkcja_t_doba'] + (float) $r['zuzycie_t_doba'],
        'prod' => (float) $r['produkcja_t_doba'], 'zuz' => (float) $r['zuzycie_t_doba'], 'prog' => $prog];
    if ($obieg === TTD_OBIEG) {
        $q->execute([$planeta, $towar, TTD_OBIEG_WLASNY]);
        if ($r = $q->fetch(PDO::FETCH_ASSOC)) return $pamiec[$k] = ['baza' => $baza, 'indeks' => 1.0, 'obrot' => (float) $r['produkcja_t_doba'], 'prod' => (float) $r['produkcja_t_doba'], 'zuz' => 0.0, 'prog' => $prog, 'wlasne' => true];
    }
    return $pamiec[$k] = ['baza' => $baza, 'indeks' => 1.0, 'obrot' => 0.0, 'prod' => 0.0, 'zuz' => 0.0, 'prog' => $prog];
}

function ttd_zapas(string $planeta, string $towar, int $t): float
{
    $q = polaczenie_bazy()->prepare('SELECT zapas_t, czas_s FROM ttd_zapasy WHERE planeta = ? AND towar = ? FOR UPDATE');
    $q->execute([$planeta, $towar]);
    $r = $q->fetch(PDO::FETCH_ASSOC);
    if (!$r) return 0.0;
    $dt = max(0, $t - (int) $r['czas_s']);
    return (float) $r['zapas_t'] * pow(0.5, $dt / TTD_ZAPAS_POLOKRES_S);
}

function ttd_zapas_zmien(string $planeta, string $towar, float $zmiana, int $t): void
{
    $przed = ttd_zapas($planeta, $towar, $t);
    // Wiersz może być nowszy od zdarzenia (gospodarka rozlicza się oknami, kursy co do sekundy): wtedy zmiana wygasa do chwili
    // wiersza, a czas zostaje. Cofnięcie czasu wygaszałoby zapas drugi raz.
    $q = polaczenie_bazy()->prepare('SELECT czas_s FROM ttd_zapasy WHERE planeta = ? AND towar = ?');
    $q->execute([$planeta, $towar]);
    $ts = max($t, (int) $q->fetchColumn());
    $z = round($przed + $zmiana * 0.5 ** (($ts - $t) / TTD_ZAPAS_POLOKRES_S), 1);
    // Archiwum cen (migracja 112): cena tuż przed dostawą/zakupem (koniec wygasania zapasu) i zaraz po niej.
    if (function_exists('archiwum_notuj')) {
        $r = ttd_rynek($planeta, $towar, $t);
        archiwum_notuj('rynek', "{$planeta}|{$towar}", $t - 1, ttd_cena($r, $przed));
        archiwum_notuj('rynek', "{$planeta}|{$towar}", $t, ttd_cena($r, $z));
    }
    polaczenie_bazy()->prepare('INSERT INTO ttd_zapasy (planeta, towar, zapas_t, czas_s) VALUES (?,?,?,?)
        ON DUPLICATE KEY UPDATE zapas_t = VALUES(zapas_t), czas_s = VALUES(czas_s)')->execute([$planeta, $towar, $z, $ts]);
}

// Cena z zapasem: nadwyżka po dostawach obniża, drenaż po zakupach podnosi (od −2,5 do +3 marż względem ceny bazowej).
function ttd_cena(array $rynek, float $zapas): float
{
    $poziom = max(-2.5, min(3.0, $rynek['poziom'] - 0.5 * $zapas / $rynek['glebia']));
    return round(max(0.4 * $rynek['baza'], $rynek['baza'] + $rynek['marza'] * $poziom), 2);
}

// Dawny bank (przed otwarciem księgi): księgowanie na rachunku firmy, także poniżej zera. Kwota dodatnia — wpływ, ujemna —
// wydatek. Po otwarciu księgi robi to ksiega_transport() (api/ksiega.php).
function ttd_ksieguj(array &$bank, string $klucz, int $kwota, string $strona, string $tytul, array $nazwy, bool $scalaj = true): void
{
    if ($kwota === 0) return;
    $konto = bank_konto($bank, $klucz);
    $bank['konta'][$klucz]['saldo'] += $kwota;
    // Wpis zbiorczy: ta sama pozycja (strona, tytuł bez liczby kursów) tego rachunku z ostatnich 10 minut realnych
    // dostaje kwotę dopisaną zamiast nowego wpisu — przy szybkim tempie (x3600) bank nie puchnie.
    $rodzaj = md5($strona . '|' . trim((string) preg_replace('/\s*\([^)]*\)/u', '', $tytul)));
    $typ = $kwota > 0 ? 'wplata' : 'wyplata';
    $bank['transakcje'] ??= [];
    $lista = &$bank['transakcje'];
    // $scalaj = false (przelew za fracht przy rozładunku) — zawsze osobny wpis.
    for ($i = count($lista) - 1, $stop = $scalaj ? max(0, $i - 60) : $i + 1; $i >= $stop; $i--) {
        $x = &$lista[$i];
        if (($x['ttd'] ?? '') === $rodzaj && ($x['typ'] ?? '') === $typ && (($x['do'] ?? null) === $klucz || ($x['od'] ?? null) === $klucz)
            && time() - (int) ($x['ttd_real'] ?? 0) < 600) {
            $x['kwota'] += abs($kwota);
            $x['ttd_n'] = (int) ($x['ttd_n'] ?? 1) + 1;
            $x['tytul'] = trim((string) preg_replace('/\s*\([^)]*\)/u', '', $tytul)) . ' (zbiorczo: ' . $x['ttd_n'] . ' rozliczeń)';
            unset($x, $lista);
            return;
        }
        unset($x);
    }
    unset($lista);
    bank_zapisz_transakcje($bank, ['ttd' => $rodzaj, 'ttd_real' => time()] + ($kwota > 0
        ? ['typ' => 'wplata', 'od' => null, 'od_nazwa' => $strona, 'od_numer' => '', 'do' => $klucz, 'do_nazwa' => $nazwy[$klucz] ?? '?', 'do_numer' => $konto['numer'], 'kwota' => $kwota, 'tytul' => $tytul]
        : ['typ' => 'wyplata', 'od' => $klucz, 'od_nazwa' => $nazwy[$klucz] ?? '?', 'od_numer' => $konto['numer'], 'do' => null, 'do_nazwa' => $strona, 'do_numer' => '', 'kwota' => -$kwota, 'tytul' => $tytul]));
}

function ttd_statek_firmy(array $firma, string $sid): ?array
{
    foreach ($firma['dane']['flota'] ?? [] as $s) if ((string) ($s['id'] ?? '') === $sid) return $s;
    return null;
}

// Miejsce postoju statku po zatrzymaniu trasy (statek zostaje tam, gdzie zaczyna cykl).
function ttd_statek_postoj(string $fid, string $sid, string $planeta): void
{
    zmien('firmy', function (&$wszystko) use ($fid, $sid, $planeta) {
        foreach ($wszystko['firmy'] as &$f) {
            if ((string) $f['id'] !== $fid) continue;
            foreach ($f['dane']['flota'] as &$s) if ((string) ($s['id'] ?? '') === $sid) $s['planeta'] = $planeta;
        }
    }, firmy_puste());
}

// Powiadomienie na pulpit (tabela powiadomienia, migracja 099) dla właściciela i menedżerów firmy.
// rodzaj: 'alarm' (pulpit trzyma 30 s — brak środków, saldo pod zerem) albo 'ttd' (10 s).
function ttd_powiadom_firme(string $fid, string $rodzaj, string $tytul, string $tresc): void
{
    if (!function_exists('patrol_powiadom')) return;
    static $loginy = null;
    if ($loginy === null) {
        $loginy = [];
        $poUid = array_column(uzytkownicy(), 'login', 'id');
        foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
            foreach ($f['czlonkowie'] ?? [] as $c) {
                if (in_array($c['rola'] ?? '', TTD_ROLE_ZARZADU, true) && isset($poUid[$c['uid']])) $loginy[(string) $f['id']][] = (string) $poUid[$c['uid']];
            }
        }
    }
    foreach (array_unique($loginy[$fid] ?? []) as $login) {
        try { patrol_powiadom($login, $rodzaj, $tytul, $tresc); } catch (Throwable $e) { /* powiadomienie nie przerywa rozliczeń */ }
    }
}

function ttd_nazwa_statku(string $fid, string $sid): string
{
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        if ((string) $f['id'] === $fid) return (string) (ttd_statek_firmy($f, $sid)['nazwa'] ?? 'statek');
    }
    return 'statek';
}

// Stałe koszty firmy na dobę świata: utrzymanie floty (Mechanika kapitana obniża), pensje kapitanów premium, odsetki.
// Tym samym liczy rozliczanie (ttd_rozlicz) i podgląd firmy (ttd_podglad).
function ttd_koszty_doby(array $f): array
{
    $utrzymanie = 0.0;
    $najem = 0.0;
    $ochrona = 0.0;
    $dzialka = 0.0;
    foreach ($f['dane']['flota'] ?? [] as $s) {
        $ochrona += ttd_piraci_ochrona_kr($s); // najemna ochrona na pokładzie (piraci)
        $dzialka += ttd_dzialka_kr_doba($s); // strzelcy i serwis działek
        // Kapitan-armator utrzymuje statek sam, firma płaci mu stawkę dobową.
        if ($a = ttd_najety((string) ($s['id'] ?? ''))) { $najem += $a['stawka']; continue; }
        $kap = ttd_kapitanowie_dostepni() ? ttd_kapitan_statku((string) $f['id'], (string) ($s['id'] ?? '')) : null;
        $utrzymanie += ttd_utrzymanie_statku($s) * ($kap['bonusy']['utrzymanie'] ?? 1);
    }
    $pensje = $najem;
    if (ttd_kapitanowie_dostepni()) {
        $q = polaczenie_bazy()->prepare('SELECT COALESCE(SUM(pensja_kr_doba), 0) FROM ttd_kapitanowie WHERE firma_id = ? AND zwolniony = 0');
        $q->execute([(string) $f['id']]);
        $pensje += (float) $q->fetchColumn();
    }
    $odsetki = ttd_kredyt_stan($f) * ttd_kredyt_warunki()['procent_rok'] / 100 / TTD_DNI_ROKU;
    $magazyny = ttd_magazyny_koszt_doby((string) $f['id']);
    return ['utrzymanie' => $utrzymanie, 'pensje' => $pensje, 'odsetki' => $odsetki, 'ochrona' => $ochrona, 'dzialka' => $dzialka, 'magazyny' => $magazyny, 'razem' => $utrzymanie + $pensje + $odsetki + $ochrona + $dzialka + $magazyny];
}

// Odczyty (lista tras, mapa, finanse — odpytywane co kilka sekund): przy szybkim tempie rozliczenie krokiem świata
// (swiat_pora, czas.php), a nie przy każdym żądaniu. Polecenia gracza wołają pełne ttd_rozlicz() od razu.
function ttd_rozlicz_odczyt(): void
{
    if (ttd_dostepna() && ttd_etap2()) ttd_piraci_powiadom(); // ultimatum piratów: alarm od razu, nie krokiem świata
    pomiar('odczyt_piraci');
    // Pełne rozliczenie (fracht czekający na zapłatę, koszty stałe) i giełda kosztują 0,3–0,8 s, a mapa, trasy i panele
    // odpytują co kilka sekund — najwyżej raz na TTD_ODCZYT_PELNY_S na świat. Pomiędzy: tanie sprawdzenie, czy jakiś
    // kurs się skończył (ttd_rozlicz_jesli_trzeba), więc rozładunek rozlicza się od razu jak dotąd.
    $plik = __DIR__ . '/dane/krok_' . preg_replace('/[^a-z0-9_]/i', '', instancja_kod() ?? 'gra') . '_ttd_odczyt_pelny.txt';
    $ostatni = @filemtime($plik);
    if ($ostatni !== false && time() - $ostatni < TTD_ODCZYT_PELNY_S) {
        ttd_rozlicz_jesli_trzeba();
        pomiar('odczyt_ttd_rozlicz');
        return;
    }
    if (!swiat_pora('ttd')) return;
    @touch($plik);
    ttd_statki_pamiec_zapomnij();
    ttd_rozlicz();
    pomiar('odczyt_ttd_rozlicz');
    gielda_dogon();
    pomiar('odczyt_gielda_dogon');
}
const TTD_ODCZYT_PELNY_S = 30;

// Rozliczenie od razu po rozładunku, wołane z miejsc odpytywanych często (pulpit co kilka sekund, Bank, Firma):
// tanie zapytanie, czy jakiś kurs się już skończył (albo statek po poleceniu dotarł na A) — tylko wtedy pełne ttd_rozlicz.
function ttd_rozlicz_jesli_trzeba(): void
{
    if (!ttd_dostepna() || !ttd_etap2()) return;
    ttd_piraci_powiadom();
    if (!swiat_pora('ttd')) return;
    $teraz = czas_teraz();
    try {
        $na = ttd_kol_zatrzymaj() ? " OR (zatrzymaj_po = 'na_a' AND start_s <= {$teraz})" : '';
        // Fracht czekający na zapłatę sprawdzają odczyty tras i mapy (ttd_rozlicz_odczyt), nie pulpit.
        if (ttd_kol_nastepna()) $na .= " OR (nastepna_od_s <= start_s AND start_s <= {$teraz})"; // pusty statek doleciał i zmienia trasę
        $zaplata = ttd_kol_zatrzymaj() ? " AND (zatrzymaj_po IS NULL OR zatrzymaj_po <> 'zaplata')" : '';
        $koniec = 'start_s + COALESCE(ladunek_s, ' . TTD_LADUNEK_S . ') + lot_s + COALESCE(rozladunek_s, ladunek_s, ' . TTD_LADUNEK_S . ')';
        if (ttd_kol_powrot()) $koniec = "CASE WHEN noga = 1 THEN start_s + obieg_s ELSE {$koniec} END"; // powrót z ładunkiem: koniec cyklu
        $q = polaczenie_bazy()->query("SELECT 1 FROM ttd_trasy WHERE status = 'aktywna' AND start_s IS NOT NULL{$zaplata}
            AND ({$koniec} <= {$teraz}{$na}) LIMIT 1");
        if (!$q->fetchColumn()) return;
    } catch (Throwable $e) { /* bez kolumn etapu 2 — pełne rozliczenie zdecyduje samo */ }
    ttd_statki_pamiec_zapomnij();
    ttd_rozlicz();
}

// Przejście firm na nową skalę zarobków, raz na firmę (dane.ttd.skala): kredyt ÷100, pensje kapitanów ÷50, opłaty frachtu
// wyższe niż teraz płacą odbiorcy — do 90% najwyższej (inaczej statki stanęłyby z ładunkiem). Rachunków nie rusza.
const TTD_SKALA = 2;
function ttd_nowa_skala(int $teraz): void
{
    $stare = [];
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) if (isset($f['dane']['ttd']) && (int) ($f['dane']['ttd']['skala'] ?? 1) < TTD_SKALA) $stare[(string) $f['id']] = true;
    if (!$stare) return;
    $db = polaczenie_bazy();
    $db->exec('DELETE FROM ttd_zapasy'); // zapasy po dostawach ze starej skali zalałyby nowe, płytsze rynki
    $trasy = $db->query('SELECT t.*, pa.nazwa AS a_nazwa, pb.nazwa AS b_nazwa FROM ttd_trasy t JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b')->fetchAll(PDO::FETCH_ASSOC);
    foreach ($trasy as $t) {
        if (!isset($stare[(string) $t['firma_id']])) continue;
        foreach (ttd_powrot($t) ? [0 => 'oplata_kr_t', 1 => 'p_oplata_kr_t'] : [0 => 'oplata_kr_t'] as $nr => $kol) {
            $n = ttd_noga($t, $nr);
            if ($n['tryb'] !== 'fracht') continue;
            $maks = ttd_ceny_nogi($n, ttd_bonusy(null), $teraz)['maks'];
            if ((float) $n['oplata_kr_t'] > $maks) $db->prepare("UPDATE ttd_trasy SET {$kol} = ? WHERE id = ?")->execute([max(0.01, round(0.9 * $maks, 2)), (int) $t['id']]);
        }
    }
    if (ttd_kapitanowie_dostepni()) {
        $q = $db->prepare('UPDATE ttd_kapitanowie SET pensja_kr_doba = GREATEST(1, ROUND(pensja_kr_doba / 50)) WHERE firma_id = ?');
        foreach (array_keys($stare) as $fid) $q->execute([(string) $fid]);
        ttd_kapitan_pamiec_wyczysc();
    }
    zmien('firmy', function (&$wszystko) use ($stare) {
        foreach ($wszystko['firmy'] as &$f) {
            if (!isset($stare[(string) $f['id']])) continue;
            $f['dane']['ttd']['kredyt'] = (int) round((int) ($f['dane']['ttd']['kredyt'] ?? 0) / 100);
            $f['dane']['ttd']['skala'] = TTD_SKALA;
        }
    }, firmy_puste());
}

// Rozliczenie wszystkiego, co minęło do teraz: kursy aktywnych tras i koszty firm. Raz na żądanie.
function ttd_rozlicz(): void
{
    static $zrobione = false;
    if ($zrobione || !ttd_dostepna() || !ttd_etap2()) return;
    $zrobione = true;
    $db = polaczenie_bazy();
    $teraz = czas_teraz();
    $wlasna = !$db->inTransaction();
    if ($wlasna) $db->beginTransaction();
    try {
        ttd_nowa_skala($teraz);
        // Kapitanowie premium czekający w portach wchodzą na pokład, gdy ich statek był w tym porcie (migracja 108).
        if (ttd_kol_poklad()) ttd_kapitanowie_zaokretuj($teraz);
        $trasy = $db->query("SELECT t.*, pa.nazwa AS a_nazwa, pb.nazwa AS b_nazwa, pa.x AS ax, pa.y AS ay, pb.x AS bx, pb.y AS by_ FROM ttd_trasy t
            JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b
            WHERE t.status = 'aktywna' AND t.start_s IS NOT NULL ORDER BY t.id FOR UPDATE")->fetchAll(PDO::FETCH_ASSOC);
        // Zakłady, w których statki ładują albo rozładowują towar. Blokada przed rynkiem, w tej samej kolejności co rozliczenie zakładów (zak_rozlicz).
        $odbiorcy = [];
        $doZakladow = array_filter($trasy, fn($t) => !empty($t['z_zakladu']) || !empty($t['p_z_zakladu']) || ($t['tryb'] ?? '') === 'zaklad' || (($t['p_tryb'] ?? '') === 'zaklad' && ttd_powrot($t)));
        if ($doZakladow) {
            gosp_wymagaj('zaklady_silnik');
            $odbiorcy = zak_odbiorcy(array_values(array_unique(array_map(fn($t) => (string) $t['firma_id'], $doZakladow))));
            $zakladyDo = $odbiorcy ? (int) $db->query('SELECT rynek_do_s FROM gosp_rozliczenie WHERE id = 1')->fetchColumn() : 0;
        }
        // Kontrakty Imperialne, do których statki wożą materiały: blokada po zakładach, przed rynkiem i bankiem.
        $kontrakty = [];
        if (array_filter($trasy, fn($t) => ($t['tryb'] ?? '') === 'kontrakt' || (($t['p_tryb'] ?? '') === 'kontrakt' && ttd_powrot($t)))) {
            gosp_wymagaj('kontrakty');
            $kontrakty = ktr_wczytaj("status = 'otwarty'", [], true);
        }
        // Magazyny firm (api/ttd_magazyny.php): blokada przed rynkiem i bankiem.
        $magazyny = ttd_magazyny_wczytaj(null, true);
        // Środki na zakup ładunku: saldo, a po otwarciu księgi także wolny limit kredytu.
        $konta = $trasy ? bank_konta(array_values(array_unique(array_map(fn($t) => 'f:' . $t['firma_id'], $trasy)))) : [];
        $saldo = [];
        $ksiegi = []; // klucz rachunku => [[kwota, strona, tytul], ...]
        $wstrzymane = [];
        $zmienione = []; // trasy, które właśnie przeszły na nową (ttd_przejdz)
        $przemyt = ttd_przemyt_dostepny();
        $polisy = ttd_polisy_dostepne();
        $polityka = ttd_polityka() && pol_przepisy(); // cła, dotacje, licencje, blokady (api/gosp_polityka.php)
        $polswiatek = []; // reputacja firm, które wiozły zakazane przesyłki
        $metal = []; // dostawy dla stoczni, zapisane po zatwierdzeniu kursów
        $kolP = ttd_kol_powrot();
        $insK = $db->prepare('INSERT INTO ttd_kursy (trasa_id, koniec_s, ilosc_t, cena_a, cena_b, przychod, koszt, uwagi' . ($kolP ? ', powrot, towar' : '')
            . ') VALUES (?,?,?,?,?,?,?,?' . ($kolP ? ',?,?' : '') . ')');
        // Statki tras (napęd, klasa: wydajność przeładunku) z floty firm.
        $firmyRoz = [];
        foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) $firmyRoz[(string) $f['id']] = $f;
        foreach ($trasy as $t) {
            // Trasy uruchomione przed poprawką ttd_uruchom mają obieg_s = 0 (i ladunek_s NULL) — dawniej pomijane po cichu,
            // choć mapa pokazywała kursy. ttd_cykl_parametry liczy wtedy obieg z lotu i postojów; zapis niżej go utrwala.
            if ((int) $t['lot_s'] <= 0) continue;
            // „Zatrzymaj po powrocie”: kurs już rozliczony, statek leci pusty na A (start_s = przylot) — po przylocie staje.
            if (($t['zatrzymaj_po'] ?? null) === 'na_a') {
                if ($teraz >= (int) $t['start_s']) {
                    $db->prepare("UPDATE ttd_trasy SET status = 'wstrzymana', start_s = NULL, zatrzymaj_po = NULL, zatrzymaj_od_s = NULL, komunikat = ? WHERE id = ?")
                        ->execute(["Statek wrócił na {$t['a_nazwa']} i stoi — trasa zatrzymana na twoje polecenie.", (int) $t['id']]);
                    $wstrzymane[] = [$t['firma_id'], $t['statek_id'], $t['a_nazwa']];
                    ttd_powiadom_firme($t['firma_id'], 'ttd', 'Transport: ' . ttd_nazwa_statku($t['firma_id'], (string) $t['statek_id']),
                        "Wrócił na {$t['a_nazwa']} i stoi — trasa {$t['a_nazwa']} → {$t['b_nazwa']} zatrzymana na twoje polecenie.");
                }
                continue;
            }
            $zatrzymajPo = in_array($t['zatrzymaj_po'] ?? null, ['rozladunek', 'powrot'], true) ? $t['zatrzymaj_po'] : null;
            $zatrzymajOd = (int) ($t['zatrzymaj_od_s'] ?? 0);
            $zatrzymano = null; // 'rozladunek' — stoi na B; 'powrot' — leci pusty na A; 'na_a' — rozładował ładunek powrotny i stoi na A
            // Cykl po cyklu: rozładunek na B rozlicza kurs, po powrocie na A zaczyna się następny cykl z czasami liczonymi
            // od nowa (magazyn A w tej chwili, jakość portów, kapitan na pokładzie). start_s — początek bieżącego cyklu.
            [$S, $L, $F, $T, $U, $PL, $PU] = ttd_cykl_parametry($t);
            $S += (int) $t['cykle_od_startu'] * $T; // zapis sprzed tej zmiany: cykle liczone od startu
            $powrot = ttd_powrot($t);               // trasa w dwie strony: po nodze 0 (A → B) jest noga 1 (B → A)
            $noga = $powrot ? (int) ($t['noga'] ?? 0) : 0;
            $czekaZaplaty = false;
            // Zaplanowana zmiana trasy (migracja 175): po najbliższym rozładunku statek leci na nowy start. Gdy w chwili zlecenia
            // był pusty (dolot albo powrót bez ładunku), zmienia trasę od razu po przylocie na A, bez nowego załadunku.
            $nastepna = ttd_nastepna($t);
            $przejscie = null; // [port, chwila]
            if ($nastepna && !$noga && ($t['zatrzymaj_po'] ?? null) !== 'zaplata' && (int) $t['nastepna_od_s'] <= $S) {
                if ($teraz >= $S && ttd_przejdz($t, $nastepna, (string) $t['a_nazwa'], $S)) $zmienione[(int) $t['id']] = true;
                continue;
            }
            if (($t['zatrzymaj_po'] ?? null) === 'zaplata') {
                // Fracht czeka w porcie docelowym na zapłatę: rozładunek dopiero, gdy odbiorcy zapłacą (ceny i kapitan teraz).
                $n = ttd_noga($t, $noga);
                if ($polityka && pol_blokada((string) $n['b_nazwa'], $teraz)) continue; // statek czeka na koniec blokady portu
                $maks0 = ttd_ceny_nogi($n, ttd_kapitan_statku($t['firma_id'], $t['statek_id'], $teraz)['bonusy'] ?? ttd_bonusy(null), $teraz)['maks'];
                if ($n['tryb'] === 'fracht' && (float) $n['oplata_kr_t'] > $maks0) continue;
                $S = max($S, $teraz - ($noga ? $T : $L + $F + $U)); // zapłacili — rozładunek kończy się teraz
                $db->prepare('UPDATE ttd_trasy SET zatrzymaj_po = NULL, zatrzymaj_od_s = NULL WHERE id = ?')->execute([(int) $t['id']]);
            }
            // Zmiana kapitana (migracja 108): stary rytm kursów liczy się tylko do początku nowego cyklu (przelicz_od_s).
            // Trasa w dwie strony przelicza czasy sama na początku każdego cyklu — granica działa tylko na cykl, który
            // jeszcze się nie zaczął (inaczej powrót po przesunięciu cyklu nigdy by się nie rozliczył).
            $granica = isset($t['przelicz_od_s']) ? (int) $t['przelicz_od_s'] : 0;
            $terazT = $granica && $granica <= $teraz && (!$powrot || $granica <= $S) ? $granica : $teraz;
            if ($terazT < ($noga ? $S + $T : $S + $L + $F + $U)) continue;
            $statek = ttd_statek_firmy($firmyRoz[$t['firma_id']] ?? ['dane' => ['flota' => []]], (string) $t['statek_id']);
            $klucz = 'f:' . $t['firma_id'];
            $saldo[$klucz] ??= $konta[$klucz]['srodki'] ?? 0;
            $sumy = [0 => ['p' => 0, 'k' => 0, 'n' => 0, 'i' => 0], 1 => ['p' => 0, 'k' => 0, 'n' => 0, 'i' => 0]]; // przychód, zakupy, kursy każdej nogi; i — część przychodu z kontraktów Imperialnych (osobne przelewy)
            $zrobione_kursy = 0;
            $magSuma = 0; // koszt zakupu towaru złożonego w magazynie: rozliczy się dopiero przy jego sprzedaży
            $kwSuma = $kwKursy = 0; // ochrona kontrwywiadowcza: kwota i kursy
            $skladki = $naprawy = $odszkodowania = 0; // polisy i szkody (api/ttd_polisy.php)
            $cla = $dotacje = $kary = 0; // przepisy Imperium
            $pmP = $pmK = 0; // zakazane przesyłki: zapłata i kary
            $kom = $powrot ? ttd_komunikaty($t['komunikat'] ?? null) : [null, null];
            $status = 'aktywna';
            $ostatni = $t['ostatni_kurs_s'];
            for ($i = 0; $i < TTD_KURSOW_NA_RAZ; $i++) {
                $tk = $noga ? $S + $T : $S + $L + $F + $U; // koniec rozładunku: noga 0 — na B, noga 1 — na A
                if ($tk > $terazT) break;
                $n = ttd_noga($t, $noga); // dalej „A” i „B” to port załadunku i rozładunku tej nogi
                // Blokada portu docelowego: statek stoi z ładunkiem do jej końca (jak fracht bez zapłaty). Blokada, która już minęła,
                // przesuwa rozładunek na swój koniec.
                if ($polityka && ($doBlokady = pol_blokada((string) $n['b_nazwa'], $tk))) {
                    if ($doBlokady > $teraz) {
                        $czekaZaplaty = true;
                        $kom[$noga] = 'Blokada: ' . $n['b_nazwa'] . ' nie przyjmuje statków do ' . sl_data_gry($doBlokady) . '. Statek czeka z ładunkiem.';
                        break;
                    }
                    $S += $doBlokady - $tk;
                    continue;
                }
                $ilosc = (float) $n['ilosc_t'];
                if (towar_jednostka((string) $n['towar']) === 'szt') $n['ilosc_t'] = $ilosc = floor($ilosc);
                // Negocjacje kapitana, który był na pokładzie przy tym kursie: lepsze ceny i większy udział we frachcie.
                $bon = ttd_kapitan_statku($t['firma_id'], $t['statek_id'], $tk)['bonusy'] ?? ttd_bonusy(null);
                ['a' => $cA, 'b' => $cB, 'maks' => $maks] = ttd_ceny_nogi($n, $bon, $tk);
                // Piraci (api/ttd_piraci.php): napad zaplanowany na przylot tej nogi zabiera część ładunku. Firma płaci za cały zakup.
                $napad = ttd_piraci_napad((int) $t['id'], $noga ? $S + $L + $F + $U + $PL + $F : $S + $L + $F);
                if ($napad) $napad = ttd_piraci_ustal($napad, $statek, (string) ($t['rozkaz_piraci'] ?? '')); // rozkaz gracza, stały rozkaz albo ustępstwo kapitana
                $udzial = $napad ? max(0.0, 1 - ttd_piraci_procent($napad) / 100) : 1.0;
                $przewiezione = $napad ? round($ilosc * $udzial, 1) : $ilosc;
                if (towar_jednostka((string) $n['towar']) === 'szt') $przewiezione = floor($przewiezione);
                $zaladowane = $ilosc;
                $uwagi = null;
                $doZakladu = $n['tryb'] === 'zaklad';
                $zWlasnego = 0.0; // tyle ton statek wziął z magazynu własnego zakładu, resztę kupiono na rynku
                $wZakladzie = 0.0; // tyle ton trafiło do magazynu własnego zakładu, reszta na rynek
                $wKontrakcie = 0.0; // tyle ton trafiło do kontraktu Imperialnego, reszta na rynek
                $krKontraktu = 0;
                $wMagazynie = 0.0; // tyle ton zamiast na rynek trafiło do magazynu firmy
                $kosztMagazynu = 0;
                $cRynku = $cB;
                if ($n['tryb'] === 'fracht') {
                    $koszt = 0;
                    if ((float) $n['oplata_kr_t'] > $maks && !ttd_kol_zatrzymaj()) {
                        // Baza bez SQL/016: dawne zachowanie — kurs bez ładunku i bez opłaty.
                        $przewiezione = 0; $przychod = 0;
                        $uwagi = $kom[$noga] = 'Nadawcy odmówili: opłata ' . number_format((float) $n['oplata_kr_t'], 2, ',', ' ') . ' kr/t, a płacą najwyżej ' . number_format($maks, 2, ',', ' ') . ' kr/t.';
                    } elseif ((float) $n['oplata_kr_t'] > $maks) {
                        // Bez zapłaty nie ma rozładunku: statek stoi z ładunkiem w porcie docelowym (zatrzymaj_po = 'zaplata'), kurs
                        // nierozliczony; każde rozliczenie sprawdza od nowa — po obniżeniu opłaty albo gdy ceny wrócą.
                        $czekaZaplaty = true;
                        $kom[$noga] = 'Odbiorcy na ' . $n['b_nazwa'] . ' płacą najwyżej ' . number_format($maks, 2, ',', ' ') . ' kr/t, a opłata to '
                            . number_format((float) $n['oplata_kr_t'], 2, ',', ' ') . ' kr/t — statek stoi z ładunkiem. Obniż opłatę albo poczekaj, aż ceny wrócą.';
                        break;
                    } else {
                        // Rozładunek = przelew od odbiorców na rachunek firmy: osobny wpis w banku przy każdym rozładunku
                        // (bez scalania), z datą świata — bez przelewu statek się nie rozładowuje (wyżej).
                        $przychod = (int) round($przewiezione * (float) $n['oplata_kr_t']);
                        $ksiegi[$klucz][] = [$przychod, 'Odbiorcy ładunku na ' . $n['b_nazwa'],
                            "Fracht {$n['a_nazwa']} → {$n['b_nazwa']}: rozładunek " . sl_data_gry($tk) . ', ' . number_format($przewiezione, 0, ',', ' ')
                            . ' t × ' . number_format((float) $n['oplata_kr_t'], 2, ',', ' ') . ' kr/t', false];
                        $kom[$noga] = null;
                    }
                } else {
                    $skadPlaneta = (int) ($noga ? $t['planeta_b'] : $t['planeta_a']);
                    $wlasny = !empty($n['z_zakladu']) && $odbiorcy ? zak_wlasny_towar($odbiorcy, (string) $t['firma_id'], $skadPlaneta, (string) $n['towar']) : null;
                    $zWlasnego = min($ilosc, round($wlasny ?? 0.0, 1, PHP_ROUND_HALF_DOWN));
                    if (towar_jednostka((string) $n['towar']) === 'szt') $zWlasnego = floor($zWlasnego);
                    $koszt = (int) round(($ilosc - $zWlasnego) * $cA);
                    if ($zWlasnego > 0 && $saldo[$klucz] < $koszt) {
                        // Na dokupienie reszty nie starczyło: statek zabiera tylko to, co miał zakład.
                        $koszt = 0;
                        $zaladowane = $zWlasnego;
                        $przewiezione = $napad ? round($zWlasnego * $udzial, 1) : min($przewiezione, $zWlasnego);
                        if (towar_jednostka((string) $n['towar']) === 'szt') $przewiezione = floor($przewiezione);
                    }
                    $przychod = (int) round($przewiezione * $cB);
                    // Własny towar nie wymaga gotówki z góry: koszt wydobycia schodzi z zapłaty za dostawę.
                    // Dostawa do zakładu nie daje zapłaty, więc tu pieniądze są potrzebne zawsze.
                    $brak = $koszt > 0 && $saldo[$klucz] < $koszt && ($doZakladu || empty(ttd_rynek_bazowy((string) $n['a_nazwa'], (string) $n['towar'])['wlasne']));
                    if ($brak && $noga) {
                        // Na ładunek powrotny nie starczyło: statek wraca pusty, trasa pracuje dalej.
                        $uwagi = $kom[1] = 'Brak środków na ładunek powrotny (' . number_format($koszt, 0, ',', ' ') . ' kr) — statek wrócił pusty.';
                        $koszt = $przychod = 0;
                        $przewiezione = 0;
                    } elseif ($brak && $nastepna) {
                        $uwagi = 'Brak środków na zakup ładunku (' . number_format($koszt, 0, ',', ' ') . ' kr) — statek przyleciał pusty i zmienia trasę.';
                        $koszt = $przychod = 0;
                        $przewiezione = 0;
                    } elseif ($brak) {
                        $kom[0] = 'Brak środków na zakup ładunku (' . number_format($koszt, 0, ',', ' ') . ' kr) — trasa wstrzymana.';
                        $status = 'wstrzymana';
                        break;
                    } elseif ($doZakladu) {
                        [$wZakladzie, $kto, $uzywa] = $odbiorcy ? zak_przyjmij($odbiorcy, (string) $t['firma_id'], (int) ($noga ? $t['planeta_a'] : $t['planeta_b']), (string) $n['towar'],
                            $przewiezione, $zakladyDo > 0 ? ($tk - $zakladyDo) / 86400 : 0.0) : [0.0, [], false];
                        $naRynek = max(0.0, round($przewiezione - $wZakladzie, 1));
                        $przychod = (int) round($naRynek * $cB);
                        if ($wZakladzie > 0) $uwagi = mb_substr('Dostawa ' . number_format($wZakladzie, 0, ',', ' ') . ' t: ' . implode(', ', $kto) . ($naRynek > 0 ? '; na rynek ' . number_format($naRynek, 0, ',', ' ') . ' t' : ''), 0, 255);
                        else $uwagi = 'Sprzedano na rynku ' . number_format($naRynek, 0, ',', ' ') . ' t: ' . ($uzywa ? 'magazyn zakładu pełny' : 'brak zakładu, który używa tego towaru');
                        $kom[$noga] = $naRynek <= 0 ? null : ($uzywa ? "Magazyn twojego zakładu na {$n['b_nazwa']} jest pełny — nadwyżka idzie na rynek."
                            : "Na {$n['b_nazwa']} nie masz czynnego zakładu, który używa tego towaru — ładunek idzie na rynek.");
                    } elseif ($n['tryb'] === 'kontrakt') {
                        $kt = $kontrakty ? ktr_dostawa($kontrakty, $n, (string) $t['firma_id'], (int) ($noga ? $t['planeta_a'] : $t['planeta_b']), $przewiezione, $tk, (float) ($statek['ladownosc'] ?? 0), $cA, $cB, $bon)
                            : ['t' => 0.0, 'kr' => 0, 'cena' => $cB, 'nazwy' => [], 'przelewy' => [], 'szuka' => false, 'limit' => false];
                        $wKontrakcie = $kt['t'];
                        $krKontraktu = $kt['kr'];
                        $naRynek = max(0.0, round($przewiezione - $wKontrakcie, 1));
                        $przychod = $krKontraktu + (int) round($naRynek * $cB);
                        // Każdy rozładunek do kontraktu to osobny przelew, jak przy frachcie.
                        foreach ($kt['przelewy'] as [$kr, $tytul]) $ksiegi[$klucz][] = [$kr, KTR_PLATNIK, $tytul, false];
                        if ($wKontrakcie > 0) $uwagi = mb_substr('Kontrakt ' . number_format($wKontrakcie, 0, ',', ' ') . ' t: ' . implode(', ', $kt['nazwy']) . ($naRynek > 0 ? '; na rynek ' . number_format($naRynek, 0, ',', ' ') . ' t' : ''), 0, 255);
                        else $uwagi = 'Sprzedano na rynku ' . number_format($naRynek, 0, ',', ' ') . ' t: kontrakt ' . ($kt['limit'] ? 'nie przyjmie teraz więcej od tej firmy' : 'nie potrzebuje teraz tego towaru');
                        $kom[$noga] = $naRynek <= 0 ? null : ($kt['limit'] ? "Twoja firma wypełniła swoją część kontraktu na {$n['b_nazwa']} — do połowy terminu nadwyżka idzie na rynek."
                            : "Kontrakt na {$n['b_nazwa']} nie potrzebuje teraz więcej tego towaru — nadwyżka idzie na rynek.");
                        if ($wKontrakcie > 0) $cB = round($przychod / max(0.1, $przewiezione), 2); // w historii kursów: średnia cena całego ładunku
                    } else {
                        $kom[$noga] = $przychod < $koszt ? 'Kurs na stracie: cena na ' . $n['b_nazwa'] . ' spadła poniżej ceny zakupu.' : null;
                    }
                    // Cena spadła poniżej zapłaconej: część ładunku przeznaczona na rynek czeka w magazynie firmy (opcja trasy).
                    $rynkowe = max(0.0, round($przewiezione - $wZakladzie - $wKontrakcie, 1));
                    $kosztT = $zaladowane > 0 ? $koszt / $zaladowane : 0.0;
                    if (!empty($t['magazyn_strata']) && $rynkowe > 0 && $cRynku < $kosztT) {
                        $mk = $t['firma_id'] . '|' . (int) ($noga ? $t['planeta_a'] : $t['planeta_b']);
                        if (isset($magazyny[$mk])) $wMagazynie = ttd_magazyn_przyjmij($magazyny[$mk], (string) $n['towar'], $rynkowe, $kosztT);
                        $kosztMagazynu = (int) round($wMagazynie * $kosztT);
                        $przychod += (int) round(($rynkowe - $wMagazynie) * $cRynku) - (int) round($rynkowe * $cRynku);
                        if ($wMagazynie > 0) $uwagi = mb_substr(($uwagi === null ? '' : $uwagi . '. ') . 'Do magazynu ' . number_format($wMagazynie, 0, ',', ' ') . ' t', 0, 255);
                        $kom[$noga] = !isset($magazyny[$mk]) ? "Kurs na stracie: cena na {$n['b_nazwa']} spadła poniżej ceny zakupu, a firma nie ma tam magazynu."
                            : ($wMagazynie < $rynkowe ? "Magazyn na {$n['b_nazwa']} jest pełny, więc reszta ładunku sprzedana ze stratą." : "Ładunek czeka w magazynie na {$n['b_nazwa']}: cena spadła poniżej ceny zakupu.");
                    }
                    if (!empty($n['z_zakladu']) && $przewiezione > 0) {
                        $uwagi = mb_substr(($uwagi === null ? '' : $uwagi . '. ') . 'Z twojego zakładu ' . number_format($zWlasnego, 0, ',', ' ') . ' t'
                            . ($zaladowane - $zWlasnego >= 0.1 ? ', z rynku ' . number_format($zaladowane - $zWlasnego, 0, ',', ' ') . ' t' : ''), 0, 255);
                        if ($wlasny === null) $kom[$noga] ??= "Na {$n['a_nazwa']} nie masz już zakładu, który wydaje ten towar — firma kupuje go na rynku.";
                        if ($zWlasnego > 0) zak_zabierz($odbiorcy, (string) $t['firma_id'], $skadPlaneta, (string) $n['towar'], $zWlasnego);
                    }
                }
                if ($przewiezione > 0) {
                    ttd_wklad_kursu($n, $przewiezione, $tk, $przychod + (int) round($wZakladzie * $cB - $zWlasnego * $cA) + $kosztMagazynu - $koszt); // rozwój planet i rankingi; towar z zakładu i dla zakładu po cenie rynkowej
                    $naRynek = max(0.0, round($przewiezione - $wZakladzie - $wKontrakcie - $wMagazynie, 1));
                    if ($zaladowane - $zWlasnego > 0) ttd_zapas_zmien($n['a_nazwa'], $n['towar'], -($zaladowane - $zWlasnego), $tk);
                    if ($naRynek > 0) ttd_zapas_zmien($n['b_nazwa'], $n['towar'], $naRynek, $tk);
                    if ($naRynek > 0 && isset(TTD_METALE[$n['towar']], TTD_POCHYLNIE[$n['b_nazwa']])) $metal[] = [$n['b_nazwa'], $n['towar'], $naRynek];
                }
                // Ochrona kontrwywiadowcza: stała opłata za zawinięcia do portów tej nogi (na dzikich planetach wyższa), bez związku z ładunkiem.
                $kw = 0;
                if (!empty($t['kontrwywiad'])) { $kw = ttd_kontrwywiad_noga($t, $noga); $kwSuma += $kw; $kwKursy++; }
                if ($napad) $uwagi = mb_substr(ttd_piraci_rozlicz($napad, $zaladowane, $przewiezione) . ($uwagi === null ? '' : '. ' . $uwagi), 0, 255);
                // Naprawa po abordażu, składki polis i odszkodowanie. Ładunek po cenie zakupu, przy frachcie po opłacie.
                $pl = null;
                if ($polisy) {
                    $zaT = $n['tryb'] === 'fracht' ? (float) $n['oplata_kr_t'] : $cA;
                    $wiozl = $przewiezione > 0 || $napad && $koszt > 0 ? $zaladowane : 0.0; // kurs bez ładunku nie ma składki ani szkody
                    $pl = ttd_polisa_kurs($t, $n, $statek, $napad, (int) $t['kursow'] + $zrobione_kursy, $noga ? $S + $L + $F + $U : $S, $tk, $wiozl * $zaT, max(0.0, $wiozl - $przewiezione) * $zaT);
                    $skladki += $pl['skladka']; $naprawy += $pl['naprawa']; $odszkodowania += $pl['odszkodowanie'];
                    if ($pl['uwaga'] !== null) $uwagi = mb_substr(($uwagi === null ? '' : $uwagi . '. ') . $pl['uwaga'], 0, 255);
                    $saldo[$klucz] += $pl['odszkodowanie'] - $pl['skladka'] - $pl['naprawa'];
                }
                $pol = $polityka && ($przewiezione > 0 || $napad && $koszt > 0) ? pol_kurs($firmyRoz[$t['firma_id']] ?? ['id' => $t['firma_id']], $n, $zaladowane, $przewiezione, $cA, $cRynku, $tk) : null;
                if ($pol) {
                    $cla += $pol['clo']; $dotacje += $pol['dotacja']; $kary += $pol['kara'];
                    if ($pol['uwaga'] !== null) $uwagi = mb_substr(($uwagi === null ? '' : $uwagi . '. ') . $pol['uwaga'], 0, 255);
                    $saldo[$klucz] += $pol['dotacja'] - $pol['clo'] - $pol['kara'];
                }
                // Zakazana przesyłka w skrytkach (api/ttd_przemyt.php): zapłata za dostarczenie albo skutki kontroli celnej.
                $pm = $przemyt ? ttd_przemyt_kurs($polswiatek, $t, $noga, $n, $statek, $noga ? $S + $L + $F + $U : $S, $tk) : null;
                if ($pm) { $pmP += $pm['przychod']; $pmK += $pm['koszt']; $uwagi = mb_substr($pm['uwaga'] . ($uwagi === null ? '' : '. ' . $uwagi), 0, 255); }
                $saldo[$klucz] += $przychod - $koszt - $kw + ($pm['przychod'] ?? 0) - ($pm['koszt'] ?? 0);
                $sumy[$noga]['p'] += $przychod; $sumy[$noga]['k'] += $koszt; $sumy[$noga]['n']++; $sumy[$noga]['i'] += $krKontraktu; $magSuma += $kosztMagazynu;
                $insK->execute([(int) $t['id'], $tk, $przewiezione, $cA, $cB, $przychod + ($pm['przychod'] ?? 0) + ($pl['odszkodowanie'] ?? 0) + ($pol['dotacja'] ?? 0), $koszt - $kosztMagazynu + $kw + ($pm['koszt'] ?? 0) + ($pl['skladka'] ?? 0) + ($pl['naprawa'] ?? 0) + ($pol ? $pol['clo'] + $pol['kara'] : 0), $uwagi, ...($kolP ? [$noga, $n['towar']] : [])]);
                $zrobione_kursy++;
                $ostatni = $tk;
                if ($nastepna) { $przejscie = [(string) $n['b_nazwa'], $tk]; break; }
                // „Zatrzymaj statek po…”: 'rozladunek' — po nodze A → B zostaje na B (bez ładunku powrotnego),
                // 'powrot' — staje na A: z ładunkiem powrotnym po jego rozładunku, bez niego po pustym locie.
                if ($zatrzymajPo && $tk >= $zatrzymajOd && (!$powrot || $noga === ($zatrzymajPo === 'powrot' ? 1 : 0))) {
                    $zatrzymano = $zatrzymajPo;
                    if ($zatrzymajPo === 'rozladunek') {
                        $status = 'wstrzymana';
                        $kom = ["Statek rozładował się na {$t['b_nazwa']} i stoi — trasa zatrzymana na twoje polecenie.", null];
                    } elseif ($powrot) {
                        $zatrzymano = 'na_a';
                        $status = 'wstrzymana';
                        $kom = ["Statek rozładował ładunek powrotny na {$t['a_nazwa']} i stoi — trasa zatrzymana na twoje polecenie.", null];
                    } else {
                        $S = $tk + $F; // przylot pusty na A
                        $kom = ["Ostatni kurs rozliczony — statek wraca pusty na {$t['a_nazwa']} i tam stanie.", null];
                    }
                    break;
                }
                if ($powrot && !$noga) { $noga = 1; continue; } // ten sam cykl: teraz ładunek powrotny
                // Następny cykl: od razu po rozładunku powrotnego ładunku na A albo po pustym powrocie;
                // czasy portów z magazynów i kapitana w tej chwili.
                $S = $powrot ? $tk : $tk + $F;
                $noga = 0;
                $blokadaA = $polityka ? pol_blokada((string) $t['a_nazwa'], $S) : null;
                if ($blokadaA) $S = $blokadaA; // załadunek dopiero po blokadzie
                $cz = ttd_czasy_cyklu($t, $statek, ttd_kapitan_statku($t['firma_id'], $t['statek_id'], $S)['bonusy'] ?? null, $S);
                // Piraci: napady tego cyklu (wywiad piratów zna rozkład trasy) — godzina postoju więcej przy przylocie.
                $cz = ttd_piraci_plan(['kursow' => (int) $t['kursow'] + $zrobione_kursy] + $t, $statek, $cz, $S);
                ttd_piraci_zapisz($t, $cz);
                [$L, $F, $U, $T, $PL, $PU] = [$cz['ladunek_s'], $cz['lot_s'], $cz['rozladunek_s'], $cz['obieg_s'], $cz['p_ladunek_s'] ?? 0, $cz['p_rozladunek_s'] ?? 0];
                if ($blokadaA && $blokadaA > $teraz) $kom[0] = 'Blokada: ' . $t['a_nazwa'] . ' nie przyjmuje statków do ' . sl_data_gry($blokadaA) . '. Załadunek ruszy po blokadzie.';
                if (!$powrot && $cz['czekanie_s'] > 0 && $kom[0] === null) {
                    $kom[0] = 'W magazynach ' . $t['a_nazwa'] . ' brakuje towaru — statek czeka na produkcję ok. ' . round($cz['czekanie_s'] / 3600, 1) . ' h.';
                }
            }
            $komunikat = ttd_komunikat($kom);
            $opis = $t['a_nazwa'] . ($powrot ? ' ⇄ ' : ' → ') . $t['b_nazwa'];
            $sumaP = $sumy[0]['p'] + $sumy[1]['p'] + $pmP + $odszkodowania + $dotacje;
            $sumaK = $sumy[0]['k'] + $sumy[1]['k'] + $kwSuma - $magSuma + $pmK + $skladki + $naprawy + $cla + $kary;
            if ($cla) $ksiegi[$klucz][] = [-$cla, 'Urząd Celny', "Cła: $opis"];
            if ($kary) $ksiegi[$klucz][] = [-$kary, 'Biuro Licencji Imperium', "Kary za brak licencji: $opis"];
            if ($dotacje) $ksiegi[$klucz][] = [$dotacje, 'Skarb Imperium', "Dotacje do przewozów: $opis"];
            if ($skladki) $ksiegi[$klucz][] = [-$skladki, TTD_UBEZPIECZYCIEL, "Składki polis: $opis"];
            if ($odszkodowania) $ksiegi[$klucz][] = [$odszkodowania, TTD_UBEZPIECZYCIEL, "Odszkodowania z polis: $opis"];
            if ($naprawy) $ksiegi[$klucz][] = [-$naprawy, 'Warsztaty portowe', "Naprawy po napadach: $opis"];
            if ($pmP) $ksiegi[$klucz][] = [$pmP, 'Zleceniodawca prywatny', "Przesyłki specjalne: $opis"];
            if ($pmK) $ksiegi[$klucz][] = [-$pmK, 'Urząd Celny i zleceniodawcy', "Kontrole przesyłek: $opis"];
            if ($kwSuma) $ksiegi[$klucz][] = [-$kwSuma, 'Kontrwywiad handlowy', "Ochrona w portach ($kwKursy kursów): $opis"];
            foreach ($sumy as $nr => $x) {
                $n = ttd_noga($t, $nr);
                $kierunek = "{$n['a_nazwa']} → {$n['b_nazwa']}";
                if ($x['k']) $ksiegi[$klucz][] = [-$x['k'], 'Rynek ' . $n['a_nazwa'], "Zakup ładunku ({$x['n']} kursów): {$kierunek}"];
                if ($x['p'] - $x['i'] && $n['tryb'] !== 'fracht') $ksiegi[$klucz][] = [$x['p'] - $x['i'], 'Rynek ' . $n['b_nazwa'], "Sprzedaż ładunku ({$x['n']} kursów): {$kierunek}"];
            }
            $kolU = ttd_kol_rozladunek() ? ', ladunek_s = ' . (int) $L . ', rozladunek_s = ' . (int) $U : '';
            if ($kolP) $kolU .= ', noga = ' . ($status === 'aktywna' ? $noga : 0) . ttd_sql_powrot(['p_ladunek_s' => $PL, 'p_rozladunek_s' => $PU]);
            // Trasa w dwie strony jest stale w cyklu — dawny dolot do A już nieaktualny.
            if ($powrot && $zrobione_kursy > 0 && ttd_kol_dolot()) $kolU .= ', dolot_z = NULL, dolot_od_s = NULL';
            // Bez ładunku powrotnego: po rozliczonym kursie start_s to przylot na A, a statek leci pusty z B: lot powrotny zapisany jak dolot
            // (skąd, od kiedy), żeby mapa rysowała go na trasie B → A, a nie stojącego przy A (mapa_ttd.js, fazaStatku).
            if (!$powrot && $zrobione_kursy > 0 && $status === 'aktywna' && !$czekaZaplaty && $zatrzymano === null && ttd_kol_dolot())
                $kolU .= ', dolot_z = ' . $db->quote((string) $t['b_nazwa']) . ', dolot_od_s = ' . (int) $ostatni;
            $db->prepare('UPDATE ttd_trasy SET kursow = kursow + ?, cykle_od_startu = 0, przychod = przychod + ?, koszt = koszt + ?,
                ostatni_kurs_s = ?, komunikat = ?, status = ?, start_s = ?, lot_s = ?, obieg_s = ?' . $kolU . ' WHERE id = ?')
                ->execute([$zrobione_kursy, $sumaP, $sumaK, $ostatni, $komunikat, $status, $status === 'aktywna' ? $S : null, $F, $T, (int) $t['id']]);
            // Powiadomienie tylko przy zmianie komunikatu trasy (przy x3600 bez zalewania pulpitu tym samym).
            if ($komunikat !== null && $komunikat !== (string) ($t['komunikat'] ?? '')) {
                $alarm = $status !== 'aktywna' && $zatrzymano === null; // brak środków
                ttd_powiadom_firme($t['firma_id'], $alarm ? 'alarm' : 'ttd',
                    ($alarm ? 'Trasa wstrzymana' : 'Transport') . ': ' . ttd_nazwa_statku($t['firma_id'], (string) $t['statek_id']) . " ({$opis})", $komunikat);
            }
            if ($przejscie) {
                if (!ttd_przejdz($t, $nastepna, ...$przejscie)) {
                    // Nowej trasy nie ma jak ruszyć (np. planeta zniknęła z mapy): statek zostaje w porcie, w którym się rozładował.
                    $db->prepare("UPDATE ttd_trasy SET status = 'wstrzymana', start_s = NULL, komunikat = ? WHERE id = ?")
                        ->execute(["Nowa trasa jest niedostępna — statek stoi na {$przejscie[0]}.", (int) $t['id']]);
                    $wstrzymane[] = [$t['firma_id'], $t['statek_id'], $przejscie[0]];
                }
                $zmienione[(int) $t['id']] = true;
                continue;
            }
            if ($czekaZaplaty) {
                $db->prepare("UPDATE ttd_trasy SET zatrzymaj_po = 'zaplata', zatrzymaj_od_s = NULL WHERE id = ?")->execute([(int) $t['id']]);
                continue;
            }
            if ($zatrzymano === 'powrot') {
                // Lot powrotny jak dolot (migracja 107): statek leci po mapie z B na A, po przylocie trasa staje.
                $kolDolot = ttd_kol_dolot() ? ', dolot_z = ' . $db->quote((string) $t['b_nazwa']) . ', dolot_od_s = ' . (int) $ostatni : '';
                $db->prepare("UPDATE ttd_trasy SET zatrzymaj_po = 'na_a', zatrzymaj_od_s = NULL{$kolDolot} WHERE id = ?")->execute([(int) $t['id']]);
            } elseif ($zatrzymano === 'na_a') {
                $db->prepare('UPDATE ttd_trasy SET zatrzymaj_po = NULL, zatrzymaj_od_s = NULL WHERE id = ?')->execute([(int) $t['id']]);
            } elseif ($zatrzymano === 'rozladunek') {
                $db->prepare('UPDATE ttd_trasy SET zatrzymaj_po = NULL, zatrzymaj_od_s = NULL WHERE id = ?')->execute([(int) $t['id']]);
                $wstrzymane[] = [$t['firma_id'], $t['statek_id'], $t['b_nazwa']]; // stoi w porcie docelowym
                continue;
            }
            if ($status !== 'aktywna') $wstrzymane[] = [$t['firma_id'], $t['statek_id'], $t['a_nazwa']];
        }

        // Kontrakty Imperialne: dostawy i postęp do bazy, premie za etap ukończony w terminie razem z przelewami za kursy.
        $wiesci = [];
        if ($kontrakty) {
            [$premie, $wiesci] = ktr_zapisz($kontrakty, $teraz);
            foreach ($premie as [$fid, $kr, $tytul]) if (isset($firmyRoz[$fid])) $ksiegi['f:' . $fid][] = [$kr, KTR_PLATNIK, $tytul, false];
        }

        ttd_przemyt_zapisz_stany($polswiatek);
        ttd_magazyny_wyprzedaj($magazyny, $firmyRoz, $teraz, $ksiegi, $metal);

        // Zmiana kapitana: od początku cyklu na A (przelicz_od_s) nowe czasy kursu z bonusami kapitana na pokładzie.
        foreach ($trasy as $t) {
            $g = isset($t['przelicz_od_s']) ? (int) $t['przelicz_od_s'] : 0;
            if ($g && $g <= $teraz && !isset($zmienione[(int) $t['id']])) ttd_przekotwicz((int) $t['id'], $g);
        }

        // Koszty firm: utrzymanie statków i odsetki kredytu za czas świata od ostatniego rozliczenia (co najmniej doba).
        $firmy = wczytaj('firmy', firmy_puste())['firmy'] ?? [];
        $rozliczone = [];
        foreach ($firmy as $f) {
            if (!isset($f['dane']['ttd'])) continue;
            $od = (int) ($f['dane']['ttd']['rozliczono_s'] ?? $f['dane']['ttd']['zalozono'] ?? $teraz);
            $dt = $teraz - $od;
            // Raz na dobę świata, ale nie częściej niż co 10 minut realnych (przy x3600 doba trwa 24 s) — bank trzyma
            // każdą transakcję w jednym dokumencie. Najwyżej 30 dób naraz (x86400: co 30 s), żeby koszty nie spadały jedną wielką kwotą.
            if ($dt < max(86400, (int) min(30 * 86400, zegar_tempo(zegar_swiata()) * 600))) continue;
            $dni = $dt / 86400;
            $kd = ttd_koszty_doby($f);
            $klucz = 'f:' . $f['id'];
            $u = (int) round($kd['utrzymanie'] * $dni);
            $o = bank_ksiega() ? 0 : (int) round($kd['odsetki'] * $dni); // w księdze odsetki nalicza i pobiera ksiega_transport()
            if ($u) $ksiegi[$klucz][] = [-$u, 'Doki i załogi', 'Utrzymanie floty (' . round($dni, 1) . ' d)'];
            $p = (int) round($kd['pensje'] * $dni);
            if ($p) $ksiegi[$klucz][] = [-$p, 'Kapitanowie', 'Pensje kapitanów (' . round($dni, 1) . ' d)'];
            $och = (int) round($kd['ochrona'] * $dni);
            if ($och) $ksiegi[$klucz][] = [-$och, 'Ochrona na pokładzie', 'Najemna ochrona statków (' . round($dni, 1) . ' d)'];
            $dz = (int) round($kd['dzialka'] * $dni);
            if ($dz) $ksiegi[$klucz][] = [-$dz, 'Doki i załogi', 'Obsługa działek (' . round($dni, 1) . ' d)'];
            $mg = (int) round($kd['magazyny'] * $dni);
            if ($mg) $ksiegi[$klucz][] = [-$mg, 'Magazyny', 'Utrzymanie magazynów (' . round($dni, 1) . ' d)'];
            if ($o) $ksiegi[$klucz][] = [-$o, 'Bank Galaktyczny', 'Odsetki od kredytu (' . round($dni, 1) . ' d)'];
            $rozliczone[(string) $f['id']] = $teraz;
        }
        if ($ksiegi || $rozliczone) {
            $nazwy = bank_wlasciciele();
            $podZero = [];
            $dobowe = array_map(fn($fid) => 'f:' . $fid, array_keys($rozliczone));
            bank_zmien(function (&$bank) use ($ksiegi, $nazwy, $dobowe, &$podZero) {
                if (!empty($bank['ksiega'])) { $podZero = ksiega_transport($ksiegi, $dobowe, $nazwy); return; }
                foreach ($ksiegi as $klucz => $lista) {
                    $przed = (int) ($bank['konta'][$klucz]['saldo'] ?? 0);
                    foreach ($lista as $w) ttd_ksieguj($bank, $klucz, $w[0], $w[1], $w[2], $nazwy, $w[3] ?? true);
                    $po = (int) ($bank['konta'][$klucz]['saldo'] ?? 0);
                    if ($przed >= 0 && $po < 0) $podZero[$klucz] = $po;
                }
            });
            // Zabrakło na koszty stałe i odsetki — alarm dla zarządu (w księdze: zaległość, w dawnym banku: saldo pod zerem).
            foreach ($podZero as $klucz => $po) {
                if ($po > 0) ttd_powiadom_firme(substr((string) $klucz, 2), 'alarm', 'Zaległości firmy',
                    'Na koszty zabrakło ' . number_format($po, 0, ',', ' ') . ' kr, a limit kredytu jest wyczerpany. Zaległość spłaci każdy następny wpływ. Uruchom zyskowne trasy albo sprzedaj statek.');
                else ttd_powiadom_firme(substr((string) $klucz, 2), 'alarm', 'Rachunek firmy pod zerem',
                    'Saldo: ' . number_format($po, 0, ',', ' ') . ' kr. Koszty floty, pensje i odsetki dalej schodzą — weź kredyt albo uruchom zyskowne trasy.');
            }
        }
        if ($rozliczone || $wstrzymane) {
            zmien('firmy', function (&$wszystko) use ($rozliczone, $wstrzymane) {
                foreach ($wszystko['firmy'] as &$f) {
                    $fid = (string) $f['id'];
                    if (isset($rozliczone[$fid])) $f['dane']['ttd']['rozliczono_s'] = $rozliczone[$fid];
                    foreach ($wstrzymane as [$wf, $ws, $pl]) {
                        if ($wf !== $fid) continue;
                        foreach ($f['dane']['flota'] as &$s) if ((string) ($s['id'] ?? '') === $ws) $s['planeta'] = $pl;
                        unset($s);
                    }
                }
            }, firmy_puste());
        }
        if ($wlasna) $db->commit();
        foreach ($wiesci as [$fid, $tytul, $tresc]) ttd_powiadom_firme($fid, 'ttd', $tytul, $tresc);
        try {
            foreach ($metal as [$p, $tw, $ile]) ttd_dostawa_dla_stoczni($p, $tw, $ile);
            ttd_swiat_krok();
            if ($wlasna && bank_ksiega()) ksiega_npc_uzgodnij(); // kasy spółek NPC na ich rachunki
        } catch (Throwable $e) { dziennik_bledow('ttd_swiat: ' . $e->getMessage() . ' w ' . basename($e->getFile()) . ':' . $e->getLine()); }
        // Imperium: złom z rozbieranych Venatorów i nowe ISD, gdy w stoczni jest nadwyżka durastali (SQL 103).
        if ($wlasna && tabela_sql_dostepna('gosp_zlomowanie')) {
            try { gosp_wymagaj('kontrakty'); ktr_krok(); }
            catch (Throwable $e) { dziennik_bledow('ktr_krok: ' . $e->getMessage() . ' w ' . basename($e->getFile()) . ':' . $e->getLine()); }
        }
        // Economy 2.0: te same wyzwalacze przesuwają rozliczenie gospodarki, więc nie zależy ono od crona (cron ma własny krok gosp).
        if ($wlasna && !defined('HOLOLINK_TRYB_CRON')) {
            try { gosp_wymagaj('gosp_rdzen'); gosp_rozlicz_odczyt(); }
            catch (Throwable $e) { dziennik_bledow('gosp_rozlicz: ' . $e->getMessage() . ' w ' . basename($e->getFile()) . ':' . $e->getLine()); }
        }
    } catch (Throwable $e) {
        if ($wlasna && $db->inTransaction()) $db->rollBack();
        dziennik_bledow('ttd_rozlicz: ' . $e->getMessage() . ' w ' . basename($e->getFile()) . ':' . $e->getLine());
        $GLOBALS['ttd_blad_rozliczen'] = $e->getMessage(); // lista tras pokaże graczowi, że kursy nie są rozliczane
    }
}

// Uruchomienie trasy: statek dolatuje z miejsca postoju na A, potem cykle. Jeden statek — jedna aktywna trasa.
// $odTeraz: statek już jest na trasie (zmiana kapitana) — nowy cykl od razu, bez dolotu.
// $skad, $chwila: port i chwila wylotu inne niż postój z floty i teraz (ttd_przejdz).
function ttd_uruchom(int $id, bool $odTeraz = false, ?string $skad = null, ?int $chwila = null): void
{
    $teraz = $chwila ?? czas_teraz();
    $kolNastepna = (ttd_kol_nastepna() ? ', nastepna = NULL, nastepna_od_s = NULL' : '');
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT t.*, pa.nazwa AS a_nazwa, pa.x AS ax, pa.y AS ay, pb.nazwa AS b_nazwa, pb.x AS bx, pb.y AS by_ FROM ttd_trasy t
        JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b WHERE t.id = ?');
    $q->execute([$id]);
    $t = $q->fetch(PDO::FETCH_ASSOC);
    if (!$t) blad('Nie ma takiej trasy.', 404);
    $q = $db->prepare("SELECT id FROM ttd_trasy WHERE firma_id = ? AND statek_id = ? AND status = 'aktywna' AND id <> ?");
    $q->execute([$t['firma_id'], $t['statek_id'], $id]);
    if ($inna = $q->fetchColumn()) blad("Ten statek obsługuje już inną aktywną trasę (#{$inna}). Najpierw ją wstrzymaj.");
    $firma = null;
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) if ((string) $f['id'] === $t['firma_id']) $firma = $f;
    $statek = $firma ? ttd_statek_firmy($firma, $t['statek_id']) : null;
    if (!$statek) blad('Statku tej trasy nie ma już we flocie firmy.');
    $hiper = (float) ($statek['hipernaped'] ?? 2);
    $kapitan = ttd_kapitanowie_dostepni() ? ttd_kapitan_statku($t['firma_id'], $t['statek_id']) : null;
    $bonusy = $kapitan['bonusy'] ?? null;
    $dolot = 0;
    $postoj = $skad ?? (string) ($statek['planeta'] ?? '');
    // Statek stoi na B (np. pauza po rozładunku), a trasa ma ładunek powrotny: zaczyna od załadunku na B i leci z nim na A,
    // bez pustego przelotu. Cykl ustawiony tak, jakby noga A → B właśnie się skończyła (noga 1, rozliczona wcześniej).
    if (!$odTeraz && ttd_kol_powrot() && ttd_powrot($t) && $postoj !== '' && mb_strtolower($postoj) === mb_strtolower($t['b_nazwa'])) {
        $cz = ttd_czasy_cyklu($t, $statek, $bonusy, $teraz);
        $wstecz = (int) $cz['ladunek_s'] + (int) $cz['lot_s'] + (int) $cz['rozladunek_s'];
        $cz = ttd_piraci_plan($t, $statek, $cz, $teraz - $wstecz, [1]); // piraci: tylko przylot z ładunkiem powrotnym
        ttd_piraci_zapisz($t, $cz, czas_teraz());
        $kolLadunek = ttd_kol_rozladunek() ? ', ladunek_s = ' . (int) $cz['ladunek_s'] . ', rozladunek_s = ' . (int) $cz['rozladunek_s'] : '';
        $kolDolot = ttd_kol_dolot() ? ', dolot_z = NULL, dolot_od_s = NULL' : '';
        $db->prepare("UPDATE ttd_trasy SET status = 'aktywna', start_s = ?, obieg_s = ?, lot_s = ?{$kolLadunek}{$kolDolot}, noga = 1" . ttd_sql_powrot($cz)
            . (ttd_kol_zatrzymaj() ? ", zatrzymaj_po = NULL, zatrzymaj_od_s = NULL" : "") . "{$kolNastepna}, cykle_od_startu = 0, komunikat = ? WHERE id = ?")
            ->execute([$teraz - $wstecz, $cz['obieg_s'], $cz['lot_s'], "Statek stoi na {$t['b_nazwa']}: zaczyna od ładunku powrotnego.", $id]);
        return;
    }
    if (!$odTeraz && $postoj !== '' && mb_strtolower($postoj) !== mb_strtolower($t['a_nazwa'])) {
        $q = $db->prepare('SELECT x, y FROM mapa_planety WHERE nazwa = ? LIMIT 1');
        $q->execute([$postoj]);
        if ($p = $q->fetch(PDO::FETCH_ASSOC)) $dolot = ttd_czasy(ttd_odl($p, ['x' => $t['ax'], 'y' => $t['ay']]), $hiper, $bonusy)['lot_s'];
    }
    // Port załadunku zablokowany w chwili przylotu: załadunek po blokadzie.
    $blokada = ttd_polityka() ? pol_blokada((string) $t['a_nazwa'], $teraz + $dolot) : null;
    if ($blokada) $dolot = $blokada - $teraz;
    // Pierwszy cykl zaczyna się po dolocie: czas załadunku zależy od tego, co wtedy będzie w magazynach A.
    $cz = ttd_czasy_cyklu($t, $statek, $bonusy, $teraz + $dolot);
    $cz = ttd_piraci_plan($t, $statek, $cz, $teraz + $dolot);
    ttd_piraci_zapisz($t, $cz, min($teraz, czas_teraz()));
    $komunikat = $blokada ? 'Blokada: ' . $t['a_nazwa'] . ' nie przyjmuje statków do ' . sl_data_gry($blokada) . '. Załadunek ruszy po blokadzie.' : ($dolot ? "Dolot z {$postoj} na {$t['a_nazwa']}." : ($odTeraz ? 'Nowy kapitan — czasy kursu przeliczone.' : null));
    if ($cz['czekanie_s'] > 0) $komunikat = trim(($komunikat ?? '') . ' W magazynach ' . $t['a_nazwa'] . ' brakuje towaru — załadunek potrwa dłużej.');
    $kolLadunek = ttd_kol_rozladunek() ? ', ladunek_s = ?, rozladunek_s = ?' : '';
    $par = [$teraz + $dolot, $cz['obieg_s'], $cz['lot_s']];
    if ($kolLadunek) array_push($par, $cz['ladunek_s'], $cz['rozladunek_s']);
    // Dolot (migracja 107): skąd i kiedy statek wyleciał do portu załadunku — do pełnego opisu położenia statku.
    $kolDolot = ttd_kol_dolot() ? ', dolot_z = ?, dolot_od_s = ?' : '';
    if ($kolDolot) array_push($par, $dolot ? $postoj : null, $dolot ? $teraz : null);
    $kolPowrot = ttd_kol_powrot() ? ', noga = 0' . ttd_sql_powrot($cz) : '';
    $db->prepare("UPDATE ttd_trasy SET status = 'aktywna', start_s = ?, obieg_s = ?, lot_s = ?{$kolLadunek}{$kolDolot}{$kolPowrot}" . (ttd_kol_zatrzymaj() ? ", zatrzymaj_po = NULL, zatrzymaj_od_s = NULL" : "") . "{$kolNastepna}, cykle_od_startu = 0, komunikat = ? WHERE id = ?")
        ->execute([...$par, $komunikat, $id]);
}

function ttd_kol_nastepna(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT nastepna, nastepna_od_s FROM ttd_trasy LIMIT 0'); $jest = true; } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Zaplanowana zmiana trasy z wiersza ttd_trasy albo null.
function ttd_nastepna(array $r): ?array
{
    $n = empty($r['nastepna']) ? null : json_decode((string) $r['nastepna'], true);
    return is_array($n) && !empty($n['planeta_a']) && !empty($n['planeta_b']) ? $n : null;
}

// Statek skończył kurs w porcie $port w chwili $chwila: trasa dostaje nowe planety i ładunki, a statek leci stamtąd na nowy start.
// Wołane w ttd_rozlicz, więc bez blad(): gdy nowej trasy nie da się ruszyć, plan znika i wynik to false.
function ttd_przejdz(array $t, array $n, string $port, int $chwila): bool
{
    $db = polaczenie_bazy();
    $id = (int) $t['id'];
    $statek = null;
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) if ((string) $f['id'] === (string) $t['firma_id']) $statek = ttd_statek_firmy($f, (string) $t['statek_id']);
    $q = $db->prepare('SELECT COUNT(*) FROM mapa_planety WHERE id IN (?, ?)');
    $q->execute([(int) $n['planeta_a'], (int) $n['planeta_b']]);
    if (!$statek || (int) $q->fetchColumn() !== 2) {
        $db->prepare('UPDATE ttd_trasy SET nastepna = NULL, nastepna_od_s = NULL WHERE id = ?')->execute([$id]);
        return false;
    }
    $db->prepare('UPDATE ttd_trasy SET planeta_a = ?, planeta_b = ?, towar = ?, ilosc_t = ?, tryb = ?, oplata_kr_t = ?' . (ttd_kol_poklad() ? ', przelicz_od_s = NULL' : '') . ' WHERE id = ?')
        ->execute([(int) $n['planeta_a'], (int) $n['planeta_b'], $n['towar'], $n['ilosc_t'], $n['tryb'], $n['oplata_kr_t'], $id]);
    if (ttd_kol_powrot()) {
        $p = $n['powrot'] ?? null;
        $db->prepare('UPDATE ttd_trasy SET p_towar = ?, p_ilosc_t = ?, p_tryb = ?, p_oplata_kr_t = ? WHERE id = ?')
            ->execute([$p['towar'] ?? null, $p['ilosc_t'] ?? null, $p['tryb'] ?? 'handel', $p['oplata_kr_t'] ?? 0, $id]);
    }
    if (ttd_kol_zrodlo()) $db->prepare('UPDATE ttd_trasy SET z_zakladu = ?, p_z_zakladu = ? WHERE id = ?')->execute([(int) !empty($n['z_zakladu']), (int) !empty($n['powrot']['z_zakladu']), $id]);
    ttd_uruchom($id, false, $port, $chwila);
    ttd_powiadom_firme((string) $t['firma_id'], 'ttd', 'Transport: ' . ttd_nazwa_statku((string) $t['firma_id'], (string) $t['statek_id']),
        "Skończył starą trasę na {$port} i przechodzi na nową: {$n['a']} " . (empty($n['powrot']) ? '→' : '⇄') . " {$n['b']}.");
    return true;
}

function ttd_kol_dolot(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT dolot_z, dolot_od_s FROM ttd_trasy LIMIT 0'); $jest = true; } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Działająca trasa właśnie dostała albo straciła ładunek powrotny ($stara — wiersz sprzed zapisu): dopasowuje cykl w locie.
//   dodany   — statek weźmie ładunek już przy najbliższym postoju na B (cykl wydłuża się o załadunek i rozładunek);
//   usunięty — gdy statek już go wiezie albo ładuje, zostawia ładunek (bez kosztu: płaci się przy rozładunku)
//              i leci na A pusty, z miejsca, w którym jest.
function ttd_powrot_dopasuj(int $id, array $stara): void
{
    $t = ttd_trasa_pelna($id);
    if (!$t || $t['status'] !== 'aktywna' || $t['start_s'] === null) return;
    $jest = ttd_powrot($t);
    if ($jest === ttd_powrot($stara)) return;
    $db = polaczenie_bazy();
    [$S, $L, $F, , $U, $PL] = ttd_cykl_parametry($stara);
    if ($jest) {
        $firma = null;
        foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) if ((string) $f['id'] === $t['firma_id']) $firma = $f;
        $cz = ttd_czasy_cyklu($t, $firma ? ttd_statek_firmy($firma, $t['statek_id']) : null,
            ttd_kapitanowie_dostepni() ? (ttd_kapitan_statku($t['firma_id'], $t['statek_id'])['bonusy'] ?? null) : null, $S);
        $pl = (int) ($cz['p_ladunek_s'] ?? 0) ?: TTD_LADUNEK_S;
        $pu = (int) ($cz['p_rozladunek_s'] ?? 0) ?: TTD_LADUNEK_S;
        $db->prepare('UPDATE ttd_trasy SET noga = 0, p_ladunek_s = ?, p_rozladunek_s = ?, obieg_s = ? WHERE id = ?')
            ->execute([$pl, $pu, 2 * $F + $L + $U + $pl + $pu, $id]);
        return;
    }
    $obieg = 2 * $F + $L + $U;
    if (empty($stara['noga'])) {
        $db->prepare('UPDATE ttd_trasy SET obieg_s = ? WHERE id = ?')->execute([$obieg, $id]);
        // Zaplanowana zmiana kapitana: początek następnego cyklu wypada teraz wcześniej.
        if (ttd_kol_poklad()) $db->prepare('UPDATE ttd_trasy SET przelicz_od_s = ? WHERE id = ? AND przelicz_od_s > ?')->execute([$S + $obieg, $id, $S]);
        return;
    }
    $teraz = czas_teraz();
    $odlot = min($teraz, $S + $L + $F + $U + $PL); // jeszcze ładuje na B — odlatuje teraz
    $start = max($teraz, $odlot + $F);
    $wLocie = $start > $teraz;
    $db->prepare('UPDATE ttd_trasy SET noga = 0, start_s = ?, obieg_s = ?, komunikat = ? WHERE id = ?')
        ->execute([$start, $obieg, $wLocie ? "Ładunek powrotny odwołany — statek leci pusty na {$t['a_nazwa']}." : null, $id]);
    if (ttd_kol_dolot()) $db->prepare('UPDATE ttd_trasy SET dolot_z = ?, dolot_od_s = ? WHERE id = ?')->execute([$wLocie ? $t['b_nazwa'] : null, $wLocie ? $odlot : null, $id]);
    if (ttd_kol_poklad()) $db->prepare('UPDATE ttd_trasy SET przelicz_od_s = ? WHERE id = ? AND przelicz_od_s IS NOT NULL')->execute([$start, $id]);
    if (ttd_kol_zatrzymaj()) {
        $po = match ($t['zatrzymaj_po'] ?? null) { 'zaplata' => null, 'powrot' => 'na_a', default => $t['zatrzymaj_po'] ?? null };
        $db->prepare('UPDATE ttd_trasy SET zatrzymaj_po = ? WHERE id = ?')->execute([$po, $id]);
    }
}

function ttd_zatrzymaj(int $id, string $status = 'wstrzymana'): void
{
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT t.firma_id, t.statek_id, t.status, pa.nazwa AS a_nazwa FROM ttd_trasy t JOIN mapa_planety pa ON pa.id = t.planeta_a WHERE t.id = ?');
    $q->execute([$id]);
    $t = $q->fetch(PDO::FETCH_ASSOC);
    if (!$t) return;
    // Statek zostaje tam, gdzie jest (w locie — w porcie, do którego leci), a nie wraca od razu na A.
    if ($t['status'] === 'aktywna') $t['a_nazwa'] = ttd_port_statku((string) $t['firma_id'], (string) $t['statek_id'], czas_teraz()) ?: $t['a_nazwa'];
    $db->prepare('UPDATE ttd_trasy SET status = ?, start_s = NULL' . (ttd_kol_powrot() ? ', noga = 0' : '') . (ttd_kol_zatrzymaj() ? ', zatrzymaj_po = NULL, zatrzymaj_od_s = NULL' : '') . (ttd_kol_nastepna() ? ', nastepna = NULL, nastepna_od_s = NULL' : '') . ' WHERE id = ?')->execute([$status, $id]);
    if ($t['status'] === 'aktywna') ttd_statek_postoj($t['firma_id'], $t['statek_id'], $t['a_nazwa']);
    ttd_piraci_odwolaj($id, czas_teraz());
}

function ttd_ostatnie_kursy(int $id, int $ile = 6): array
{
    if (!ttd_etap2()) return [];
    $q = polaczenie_bazy()->prepare('SELECT * FROM ttd_kursy WHERE trasa_id = ? ORDER BY koniec_s DESC LIMIT ' . $ile);
    $q->execute([$id]);
    return array_map(fn($r) => ['koniec_s' => (int) $r['koniec_s'], 'ilosc_t' => (float) $r['ilosc_t'], 'cena_a' => (float) $r['cena_a'],
        'cena_b' => (float) $r['cena_b'], 'przychod' => (int) $r['przychod'], 'koszt' => (int) $r['koszt'], 'uwagi' => $r['uwagi'],
        'powrot' => !empty($r['powrot']), 'towar_nazwa' => empty($r['towar']) ? null : ttd_wymagania_towaru((string) $r['towar'])['nazwa']], $q->fetchAll(PDO::FETCH_ASSOC));
}

// ---------- kto widzi czyje statki ----------
const TTD_WYWIAD_DNI = 7; // tyle dni świata raport „Szlaki” pokazuje statki celu na mapie

// Gdzie statek jest w chwili $t (to samo liczy fazaStatku w js/aplikacje/mapa_ttd.js):
// ['port' => nazwa] albo lot z 'dx', 'dy' (kierunek); zawsze 'x', 'y' i 'koniec_s' (null: czeka na zapłatę).
function ttd_faza(array $s, int $t): array
{
    $A = [$s['a'], $s['ax'], $s['ay']];
    $B = [$s['b'], $s['bx'], $s['by']];
    $port = fn(array $p, ?int $koniec) => ['port' => $p[0], 'x' => $p[1], 'y' => $p[2], 'koniec_s' => $koniec];
    $lot = function (array $z, array $do, int $od, int $koniec) use ($t): array {
        $f = min(1.0, max(0.0, ($t - $od) / max(1, $koniec - $od)));
        $d = hypot($do[1] - $z[1], $do[2] - $z[2]) ?: 1.0;
        return ['port' => null, 'x' => $z[1] + ($do[1] - $z[1]) * $f, 'y' => $z[2] + ($do[2] - $z[2]) * $f, 'koniec_s' => $koniec,
            'dx' => ($do[1] - $z[1]) / $d, 'dy' => ($do[2] - $z[2]) / $d];
    };
    $W = $s['powrot'];
    if ($s['czeka_zaplata']) return $port($W && $s['noga'] ? $A : $B, null);
    if ($t < $s['start_s']) {
        if ($s['dolot_z'] && $s['dolot_od_s'] && mb_strtolower((string) $s['dolot_z']) === mb_strtolower((string) $s['b'])) return $lot($B, $A, $s['dolot_od_s'], $s['start_s']);
        if ($s['dolot_x'] !== null && $s['dolot_od_s']) return $lot([$s['dolot_z'], $s['dolot_x'], $s['dolot_y']], $A, $s['dolot_od_s'], $s['start_s']);
        return $port($A, $s['start_s']);
    }
    $F = max(1, (int) $s['lot_s']);
    $nogi = [['p', $A, $s['ladunek_s']], ['l', $A, $F, $B], ['p', $B, $s['rozladunek_s']]];
    if ($W) array_push($nogi, ['p', $B, $W['ladunek_s']], ['l', $B, $F, $A], ['p', $A, $W['rozladunek_s']]);
    else $nogi[] = ['l', $B, max(1, $s['obieg_s'] - $s['ladunek_s'] - $F - $s['rozladunek_s']), $A];
    $obieg = max(1, array_sum(array_column($nogi, 2)));
    $od = $t - ($t - $s['start_s']) % $obieg;
    foreach ($nogi as $n) {
        if ($t < $od + $n[2]) break;
        $od += $n[2];
    }
    return $n[0] === 'p' ? $port($n[1], $od + $n[2]) : $lot($n[1], $n[3], $od, $od + $n[2]);
}

// Ważne raporty „Szlaki” gracza: klucz celu ('f:<firma>' albo 't:<firma>:<statek>') → ['jakosc', 'falszywy']. Wygrywa najnowszy.
function ttd_wywiad_szlaki(string $uid): array
{
    if (!tabela_sql_dostepna('wywiad_raporty')) return [];
    $w = [];
    try {
        $falsz = tabela_sql_dostepna('wywiad_pulapki') ? 'falszywy' : '0 AS falszywy';
        $q = polaczenie_bazy()->prepare("SELECT cel_typ, cel_id, jakosc, {$falsz} FROM wywiad_raporty
            WHERE wlasciciel_uid = ? AND kategoria = 'szlaki' AND chwila_s BETWEEN ? AND ? ORDER BY chwila_s, id");
        $t = czas_teraz();
        $q->execute([$uid, $t - TTD_WYWIAD_DNI * 86400, $t]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $w[$r['cel_typ'] === 'firma' ? 'f:' . $r['cel_id'] : (string) $r['cel_id']] = ['jakosc' => (int) $r['jakosc'], 'falszywy' => (bool) $r['falszywy']];
        }
    } catch (Throwable $e) { dziennik_bledow('ttd_wywiad_szlaki: ' . $e->getMessage()); }
    return $w;
}

// Wszystkie statki w ruchu (firmy graczy i flota świata), członkowie firm i symbole spółek — wspólne dla każdego widza.
// Mapa odpytuje co kilka sekund, a złożenie tego to dwa odczyty dokumentu firm i dokument floty świata (0,15–0,4 s),
// więc wynik leży w api/dane/pamiec_ttd_statki_<świat>.json najwyżej TTD_STATKI_PAMIEC_S. Kasują go polecenia transportu
// (obsluz_ttd, POST) i rozliczenia (ttd_rozlicz_odczyt, ttd_rozlicz_jesli_trzeba): zmiana trasy jest na mapie od razu.
const TTD_STATKI_PAMIEC_S = 15;
function ttd_statki_pamiec_plik(): string
{
    return __DIR__ . '/dane/pamiec_ttd_statki_' . preg_replace('/[^a-z0-9_]/i', '', instancja_kod() ?? 'gra') . '.json';
}

function ttd_statki_pamiec_zapomnij(): void
{
    @unlink(ttd_statki_pamiec_plik());
    static $poKoncu = false;
    if (!$poKoncu) { $poKoncu = true; register_shutdown_function(fn() => @unlink(ttd_statki_pamiec_plik())); }
}

function ttd_statki_pamiec(): array
{
    $plik = ttd_statki_pamiec_plik();
    $t = @filemtime($plik);
    if ($t !== false && time() - $t < TTD_STATKI_PAMIEC_S && is_array($z = json_decode((string) @file_get_contents($plik), true))
        && isset($z['wszystkie'], $z['czlonkowie'], $z['symbole'])) return $z;
    $w = ['wszystkie' => [...ttd_statki_w_locie(), ...ttd_swiat_statki()], 'czlonkowie' => [], 'symbole' => []];
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        $w['czlonkowie'][(string) $f['id']] = array_values(array_map(fn($c) => (string) ($c['uid'] ?? ''), (array) ($f['czlonkowie'] ?? [])));
        if (($f['spolka_symbol'] ?? '') !== '') $w['symbole'][(string) $f['spolka_symbol']] = (string) $f['id'];
    }
    $tmp = $plik . '.' . getmypid() . '.tmp';
    if (@file_put_contents($tmp, json_encode($w, JSON_UNESCAPED_UNICODE)) !== false) @rename($tmp, $plik);
    return $w;
}

// Statki na mapę dla tego konta (null: gość). MG widzi wszystkie, gracz statki swoich firm. Cudze: w porcie nazwa i firma,
// w locie nic, chyba że gracz ma świeży raport „Szlaki”: jakość 1–2 daje namiar, od 3 trasę i ładunek.
function ttd_statki_widoczne(?array $u): array
{
    $p = ttd_statki_pamiec();
    $wszystkie = $p['wszystkie'];
    $czysty = fn(array $s) => array_diff_key($s, ['fid' => 1, 'sid' => 1]);
    if (($u['rola'] ?? '') === 'mg') return array_map($czysty, $wszystkie);
    $uid = (string) ($u['id'] ?? '');
    $moje = [];
    foreach ($p['czlonkowie'] as $fid => $uidy) if ($uid !== '' && in_array($uid, $uidy, true)) $moje[(string) $fid] = true;
    $symbole = $p['symbole'];
    $raporty = $uid !== '' ? ttd_wywiad_szlaki($uid) : [];
    $t = czas_teraz();
    $w = [];
    foreach ($wszystkie as $s) {
        $fid = !empty($s['npc']) ? ($symbole[$s['fid']] ?? '') : (string) $s['fid'];
        if ($fid !== '' && isset($moje[$fid])) { $w[] = $czysty($s); continue; }
        $r = $fid === '' ? null : ($raporty["t:{$fid}:{$s['sid']}"] ?? $raporty['f:' . $fid] ?? null);
        if ($r && $r['falszywy'] && !($s = ttd_falszywy_kurs($s, $wszystkie))) continue;
        if ($r && $r['jakosc'] >= 3) { $w[] = $czysty($s) + ['wywiad' => true]; continue; }
        $f = ttd_faza($s, $t);
        $kto = ['trasa' => $s['trasa'], 'npc' => !empty($s['npc']), 'firma' => $s['firma'], 'statek' => $s['statek'], 'x' => $f['x'], 'y' => $f['y']];
        if ($f['port'] !== null) $w[] = $kto + ['port' => $f['port'], 'koniec_s' => $f['koniec_s']];
        elseif ($r) $w[] = $kto + ['namiar_s' => $t, 'dx' => $f['dx'], 'dy' => $f['dy'], 'wywiad' => true];
    }
    return $w;
}

// Fałszywy raport: statek dostaje kurs innego statku spółki, zawsze tego samego, więc mapa nie zdradza fałszywki.
function ttd_falszywy_kurs(array $s, array $wszystkie): ?array
{
    $naj = null;
    $min = PHP_INT_MAX;
    foreach ($wszystkie as $x) {
        if (empty($x['npc']) || $x['trasa'] === $s['trasa'] || $x['fid'] === $s['fid']) continue;
        $h = crc32($s['trasa'] . '|' . $x['trasa']);
        if ($h < $min) { $min = $h; $naj = $x; }
    }
    return $naj ? array_intersect_key($s, ['trasa' => 1, 'npc' => 1, 'firma' => 1, 'statek' => 1, 'fid' => 1, 'sid' => 1]) + $naj : null;
}

// Statki wszystkich firm na aktywnych trasach (jak pojazdy konkurencji w OpenTTD) — położenie liczy przeglądarka
// z cyklu trasy. Tylko trasy między planetami jawnymi.
function ttd_statki_w_locie(): array
{
    if (!ttd_dostepna() || !ttd_etap2()) return [];
    $nazwy = [];
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        $nazwy[(string) $f['id']] = ['firma' => $f['nazwa'], 'statki' => array_column($f['dane']['flota'] ?? [], 'nazwa', 'id')];
    }
    // t.* — także ladunek_s (czas w porcie) i dolot (migracja 107): miejsce wylotu do A, żeby statek leciał po mapie.
    $dolot = ttd_kol_dolot();
    $powrot = ttd_kol_powrot();
    $q = polaczenie_bazy()->query("SELECT t.*, pa.nazwa AS a, pa.x AS ax, pa.y AS ay,
            pb.nazwa AS b, pb.x AS bx, pb.y AS by_, g.nazwa AS towar_nazwa" . ($powrot ? ', gp.nazwa AS p_towar_nazwa' : '') . ($dolot ? ', pd.x AS dolot_x, pd.y AS dolot_y' : '') . "
        FROM ttd_trasy t JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b
        LEFT JOIN gosp_towary g ON g.kod = t.towar" . ($powrot ? ' LEFT JOIN gosp_towary gp ON gp.kod = t.p_towar' : '') . ($dolot ? ' LEFT JOIN mapa_planety pd ON pd.nazwa = t.dolot_z' : '') . "
        WHERE t.status = 'aktywna' AND t.start_s IS NOT NULL");
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if (!publ_jawna($r['a']) || !publ_jawna($r['b'])) continue;
        if (!empty($r['dolot_z']) && !publ_jawna((string) $r['dolot_z'])) $r['dolot_z'] = $r['dolot_od_s'] = $r['dolot_x'] = $r['dolot_y'] = null; // nie zdradza położenia planety
        $n = $nazwy[$r['firma_id']] ?? ['firma' => '?', 'statki' => []];
        $w[] = ['fid' => (string) $r['firma_id'], 'sid' => (string) $r['statek_id'], 'trasa' => (int) $r['id'], 'firma' => $n['firma'], 'statek' => $n['statki'][$r['statek_id']] ?? 'statek',
            'towar' => $r['towar_nazwa'] ?? $r['towar'], 'a' => $r['a'], 'b' => $r['b'],
            'ax' => (float) $r['ax'], 'ay' => (float) $r['ay'], 'bx' => (float) $r['bx'], 'by' => (float) $r['by_'],
            'start_s' => (int) $r['start_s'], 'obieg_s' => (int) $r['obieg_s'], 'lot_s' => (int) $r['lot_s'], 'ladunek_s' => (int) ($r['ladunek_s'] ?? 0) ?: TTD_LADUNEK_S,
            'rozladunek_s' => (int) ($r['rozladunek_s'] ?? 0) ?: ((int) ($r['ladunek_s'] ?? 0) ?: TTD_LADUNEK_S),
            // ładunek powrotny: sam towar i czasy portów (bez tonażu i opłat — to widzą także inni gracze)
            'powrot' => ttd_powrot($r) ? ['towar_nazwa' => $r['p_towar_nazwa'] ?? $r['p_towar'], 'ladunek_s' => (int) $r['p_ladunek_s'] ?: TTD_LADUNEK_S,
                'rozladunek_s' => (int) $r['p_rozladunek_s'] ?: TTD_LADUNEK_S] : null,
            'noga' => (int) ($r['noga'] ?? 0), 'czeka_zaplata' => ($r['zatrzymaj_po'] ?? null) === 'zaplata', 'czeka_blokada' => ttd_czeka_blokada($r),
            'dolot_z' => $r['dolot_z'] ?? null, 'dolot_od_s' => isset($r['dolot_od_s']) ? (int) $r['dolot_od_s'] : null,
            'dolot_x' => isset($r['dolot_x']) ? (float) $r['dolot_x'] : null, 'dolot_y' => isset($r['dolot_y']) ? (float) $r['dolot_y'] : null];
    }
    return $w;
}

// ---------- rozwój planet od dostaw i rankingi firm (migracja 116) ----------
//
// Każdy rozliczony kurs rozwija planetę docelową B (i słabiej planetę A, jeśli sama produkuje ten towar).
// Liczy się tylko to, czego B potrzebuje. Chłonność (ttd_chlonnosc) mieści 3 doby zużycia towaru i zwalnia się
// w tempie zużycia, więc na dłuższą metę liczy się najwyżej jedna doba zużycia na dobę, dla wszystkich firm razem.
// Osobno od zapasu rynku (ttd_zapasy): nadmiar nie zajmuje chłonności, więc zalanie rynku nie zatrzymuje rozwoju.
// Towar, którego B zużywa więcej, niż produkuje, ma wagę 1, pozostałe 0,25; towar, którego B nie zużywa — 0.
//   przyrost = 0,2% × wartość dostawy (cena lokalna) / (PKB bazowe na dobę + 5 mld) / (1 + dotychczasowy rozwój)²
// 5 mld w mianowniku: małe planety nie rosną skokowo; kwadrat: im bardziej rozwinięta planeta, tym wolniej rośnie.
// Przyrost jest trwały i liczony od PKB bazowego (gosp_rynek bez rozwoju): 0,01 = 1% PKB = 1 punkt firmy.
// ttd_wklad trzyma wkład każdej firmy osobno; rozwój planety to suma wkładów. Mnoży produkcję i zużycie
// w publ_rynek (bańki, karta planety, ranking PKB) i w ttd_rynek (magazyny i chłonność rynku).
// Wkład zostaje po usunięciu trasy (ttd_kursy kasują się razem z trasą), więc rankingi nie tracą historii.

const TTD_ROZWOJ_TEMPO = 0.002;        // przyrost za dostawę wartą tyle co mianownik (0,2%)
const TTD_ROZWOJ_PROG_KR = 5e9;        // dodatek do PKB bazowego w mianowniku (kr/dobę)
const TTD_ROZWOJ_CHLONNOSC_DOB = 3;    // tyle dób zużycia planeta przyjmie naraz
const TTD_ROZWOJ_WAGA_NADWYZKI = 0.25; // towar, którego planeta ma dość własnego
const TTD_ROZWOJ_UDZIAL_A = 0.25;      // rozwój planety załadunku (eksport własnej produkcji)

function ttd_wklad_dostepny(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT przyrost FROM ttd_wklad LIMIT 0'); polaczenie_bazy()->query('SELECT zajete_t FROM ttd_chlonnosc LIMIT 0'); $jest = true; } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Rozwój planety od dostaw (0,05 = PKB wyższe o 5% od bazowego). $dodaj — dopisz nowy wkład do pamięci żądania.
function ttd_rozwoj(string $planeta, float $dodaj = 0.0): float
{
    static $suma = null;
    if (!ttd_wklad_dostepny()) return 0.0;
    if ($suma === null) {
        $suma = [];
        foreach (polaczenie_bazy()->query('SELECT planeta, SUM(przyrost) AS p FROM ttd_wklad GROUP BY planeta')->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $suma[mb_strtolower((string) $r['planeta'])] = (float) $r['p'];
        }
    }
    $k = mb_strtolower($planeta);
    if ($dodaj !== 0.0) $suma[$k] = ($suma[$k] ?? 0.0) + $dodaj;
    return $suma[$k] ?? 0.0;
}

// PKB bazowe planety na dobę, bez rozwoju — ten sam wzór co w publ_rynek (produkcja + przetwórstwo).
function ttd_pkb_bazowe(string $planeta): float
{
    static $pamiec = [];
    $k = mb_strtolower($planeta);
    if (isset($pamiec[$k])) return $pamiec[$k];
    $q = polaczenie_bazy()->prepare("SELECT COALESCE(SUM((produkcja_t_doba + ? * zuzycie_t_doba) * cena_kr_t), 0) FROM gosp_rynek
        WHERE planeta = ? AND obieg = 'oficjalny_hurt'");
    $q->execute([PUBL_PRZETWORSTWO, $planeta]);
    return $pamiec[$k] = (float) $q->fetchColumn();
}

function ttd_wklad_zapisz(string $fid, string $planeta, float $przyrost, float $dostarczono, float $nadano, float $tpc, int $zysk): void
{
    polaczenie_bazy()->prepare('INSERT INTO ttd_wklad (firma_id, planeta, przyrost, dostarczono_t, nadano_t, tonoparseki, zysk_kr) VALUES (?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE przyrost = przyrost + VALUES(przyrost), dostarczono_t = dostarczono_t + VALUES(dostarczono_t),
            nadano_t = nadano_t + VALUES(nadano_t), tonoparseki = tonoparseki + VALUES(tonoparseki), zysk_kr = zysk_kr + VALUES(zysk_kr)')
        ->execute([$fid, $planeta, $przyrost, $dostarczono, $nadano, $tpc, $zysk]);
}

// Ile ton dostawy planeta naprawdę wchłonie (reszta nie rozwija). Zajęta chłonność maleje o dobowe zużycie na dobę.
function ttd_wchlon(string $planeta, string $towar, float $ilosc, float $zuzycie, int $t): float
{
    if ($zuzycie <= 0) return 0.0;
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT zajete_t, czas_s FROM ttd_chlonnosc WHERE planeta = ? AND towar = ? FOR UPDATE');
    $q->execute([$planeta, $towar]);
    $r = $q->fetch(PDO::FETCH_ASSOC);
    // Kursy różnych tras rozliczają się po kolei, nie po czasie: zegar chłonności nigdy się nie cofa.
    $czas = $r ? max($t, (int) $r['czas_s']) : $t;
    $zajete = $r ? max(0.0, (float) $r['zajete_t'] - $zuzycie * ($czas - (int) $r['czas_s']) / 86400) : 0.0;
    $przyjete = max(0.0, min($ilosc, TTD_ROZWOJ_CHLONNOSC_DOB * $zuzycie - $zajete));
    $db->prepare('INSERT INTO ttd_chlonnosc (planeta, towar, zajete_t, czas_s) VALUES (?,?,?,?)
        ON DUPLICATE KEY UPDATE zajete_t = VALUES(zajete_t), czas_s = VALUES(czas_s)')->execute([$planeta, $towar, $zajete + $przyjete, $czas]);
    return $przyjete;
}

// Wkład jednego kursu: rozwój planet i liczniki rankingów.
function ttd_wklad_kursu(array $t, float $ilosc, int $tk, int $zysk): void
{
    if ($ilosc <= 0 || !ttd_wklad_dostepny()) return;
    $fid = (string) $t['firma_id'];
    $a = (string) $t['a_nazwa'];
    $b = (string) $t['b_nazwa'];
    $rA = ttd_rynek($a, (string) $t['towar'], $tk);
    $rB = ttd_rynek($b, (string) $t['towar'], $tk);
    $potrzebne = ttd_wchlon($b, (string) $t['towar'], $ilosc, $rB['zuz'], $tk);
    $przyrost = function (string $planeta, float $wartosc): float {
        $pkb = ttd_pkb_bazowe($planeta);
        if ($pkb <= 0 || $wartosc <= 0) return 0.0;
        $p = TTD_ROZWOJ_TEMPO * $wartosc / ($pkb + TTD_ROZWOJ_PROG_KR) / pow(1 + ttd_rozwoj($planeta), 2);
        ttd_rozwoj($planeta, $p);
        return $p;
    };
    $pB = $przyrost($b, $potrzebne * $rB['cena'] * ($rB['zuz'] > $rB['prod'] ? 1.0 : TTD_ROZWOJ_WAGA_NADWYZKI));
    $pA = $rA['prod'] > 0 ? $przyrost($a, TTD_ROZWOJ_UDZIAL_A * $potrzebne * $rA['cena']) : 0.0;
    $pc = ttd_odl(['x' => $t['ax'], 'y' => $t['ay']], ['x' => $t['bx'], 'y' => $t['by_']]);
    ttd_wklad_zapisz($fid, $b, $pB, $ilosc, 0.0, $ilosc * $pc, $zysk);
    ttd_wklad_zapisz($fid, $a, $pA, 0.0, $ilosc, 0.0, 0);
}

// Rankingi firm. Zakładki „jawne” podają wartości. W pozostałych (majątek, tonaż…) serwer wysyła samo miejsce,
// a wartość tylko przy firmach gracza. Planety zastrzeżone nie liczą się do zakładek jawnych — suma by je zdradziła.
// Każda zakładka ma dwie kolejności: 'lista_doba' (wynik podzielony przez doby świata od założenia firmy; młodsza niż
// TTD_RANKING_MIN_DNI liczy się jak tyle dób, żeby jeden udany kurs nie dawał pierwszego miejsca) i 'lista' (razem).
const TTD_RANKING_MIN_DNI = 10;

function ttd_ranking(array $u): array
{
    $teraz = czas_teraz();
    $uid = (string) $u['id'];
    $zera = ['rozwoj' => 0.0, 'pkb' => 0.0, 'zasieg' => 0, 'tonaz' => 0.0, 'praca' => 0.0, 'zysk' => 0];
    $konta = bank_konta();
    $wklad = [];
    $planety = [];
    if (ttd_wklad_dostepny()) {
        foreach (polaczenie_bazy()->query('SELECT * FROM ttd_wklad')->fetchAll(PDO::FETCH_ASSOC) as $r) {
            $f = 'f' . $r['firma_id']; // przedrostek: klucz zawsze tekstowy
            $wklad[$f] ??= $zera;
            $wklad[$f]['tonaz'] += (float) $r['dostarczono_t'];
            $wklad[$f]['praca'] += (float) $r['tonoparseki'];
            $wklad[$f]['zysk'] += (int) $r['zysk_kr'];
            if (!publ_jawna((string) $r['planeta'])) continue;
            $p = (float) $r['przyrost'];
            $wklad[$f]['rozwoj'] += 100 * $p;
            $wklad[$f]['pkb'] += $p * ttd_pkb_bazowe((string) $r['planeta']);
            $wklad[$f]['zasieg']++;
            if ($p > 0) $planety[(string) $r['planeta']][$f] = 100 * $p;
        }
    }
    $podmioty = [];
    if (tabela_sql_dostepna('gosp_podmioty')) $podmioty = polaczenie_bazy()->query("SELECT id, utworzono_s FROM gosp_podmioty WHERE rodzaj = 'firma'")->fetchAll(PDO::FETCH_KEY_PAIR);
    $firmy = [];
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        $id = 'f' . $f['id'];
        if (!isset($f['dane']['ttd']) && !isset($wklad[$id])) continue;
        // Firmy bez zapisanej daty założenia: pierwszy ślad w rejestrze podmiotów, a bez niego brak wyniku na dobę.
        $od = (int) ($f['dane']['ttd']['zalozono'] ?? $podmioty[(string) $f['id']] ?? 0);
        $firmy[$id] = ['dni' => $od > 0 ? max(0, $teraz - $od) / 86400 : null, 'nazwa' => (string) $f['nazwa'], 'moja' => in_array(firma_rola($f, $uid), TTD_ROLE_ZARZADU, true),
            'majatek' => (int) ($konta['f:' . $f['id']]['saldo'] ?? 0) - ttd_kredyt_stan($f, $konta['f:' . $f['id']] ?? [])]
            + ($wklad[$id] ?? $zera);
    }
    // Od najlepszej firmy; równe wartości dzielą miejsce (w jego obrębie kolejność alfabetyczna).
    $lista = function (array $wartosci, bool $jawne) use ($firmy): array {
        uksort($wartosci, fn($x, $y) => ($wartosci[$y] <=> $wartosci[$x]) ?: strcmp($firmy[$x]['nazwa'], $firmy[$y]['nazwa']));
        $w = [];
        $nr = $miejsce = 0;
        $poprz = null;
        foreach ($wartosci as $id => $v) {
            $nr++;
            if ($poprz === null || $v != $poprz) $miejsce = $nr;
            $poprz = $v;
            $w[] = ['miejsce' => $miejsce, 'dni' => $firmy[$id]['dni'] === null ? null : (int) floor($firmy[$id]['dni']), 'firma' => $firmy[$id]['nazwa'], 'moja' => $firmy[$id]['moja'],
                'wartosc' => $jawne || $firmy[$id]['moja'] ? round((float) $v, 6) : null];
        }
        return $w;
    };
    $naDobe = function (array $wartosci) use ($firmy): array {
        $w = [];
        foreach ($wartosci as $id => $v) if ($firmy[$id]['dni'] !== null) $w[$id] = $v / max(TTD_RANKING_MIN_DNI, $firmy[$id]['dni']);
        return $w;
    };
    $zakladki = [];
    foreach ([
        ['rozwoj', 'Rozwój planet', 'pkt', true, '1 punkt = PKB planety wyższe o 1% (od poziomu wyjściowego) dzięki dostawom firmy.'],
        ['pkb', 'Dodane PKB', 'kr/dobę', true, 'O ile kredytów na dobę wzrosło PKB planet dzięki firmie. Tu liczy się rozwijanie dużych gospodarek.'],
        ['majatek', 'Majątek', 'kr', false, 'Rachunek minus kredyt, od najbogatszej firmy. Kwoty innych firm są tajne — widzisz tylko swoją.'],
        ['tonaz', 'Tonaż', 't', false, 'Ładunek dostarczony do portów docelowych. Wynik widzisz tylko przy swojej firmie.'],
        ['praca', 'Praca przewozowa', 't·pc', false, 'Tony razy parseki: liczy się i ładunek, i odległość. Wynik widzisz tylko przy swojej firmie.'],
        ['zysk', 'Zysk z kursów', 'kr', false, 'Przychody z kursów minus zakup ładunku (bez utrzymania floty, pensji i odsetek). Wynik widzisz tylko przy swojej firmie.'],
        ['zasieg', 'Zasięg', 'planet', true, 'Liczba planet, na których firma ładowała albo rozładowywała towar.'],
    ] as [$kod, $nazwa, $jednostka, $jawne, $opis]) {
        $zakladki[] = ['kod' => $kod, 'nazwa' => $nazwa, 'jednostka' => $jednostka, 'jawne' => $jawne, 'opis' => $opis,
            'lista' => $lista(array_map(fn($f) => $f[$kod], $firmy), $jawne), 'lista_doba' => $lista($naDobe(array_map(fn($f) => $f[$kod], $firmy)), $jawne)];
    }
    $wgPlanet = [];
    foreach ($planety as $nazwa => $punkty) {
        $wgPlanet[] = ['planeta' => (string) $nazwa, 'rozwoj' => round(100 * ttd_rozwoj((string) $nazwa), 4),
            'lista' => $lista(array_intersect_key($punkty, $firmy), true), 'lista_doba' => $lista($naDobe(array_intersect_key($punkty, $firmy)), true)];
    }
    usort($wgPlanet, fn($x, $y) => $y['rozwoj'] <=> $x['rozwoj']);
    // Zbudowane ISD: lista prestiżu Imperium (api/kontrakty.php). Błąd w niej nie zabiera pozostałych rankingów.
    try { gosp_wymagaj('kontrakty'); $isd = ktr_prestiz($u); }
    catch (Throwable $e) { dziennik_bledow('ktr_prestiz: ' . $e->getMessage() . ' w ' . basename($e->getFile()) . ':' . $e->getLine()); $isd = null; }
    return ['zakladki' => $zakladki, 'planety' => $wgPlanet, 'dostepny' => ttd_wklad_dostepny(), 'min_dni' => TTD_RANKING_MIN_DNI, 'isd' => $isd];
}

// ---------- kapitanowie statków ----------
//
// Kapitan to zwykły NPC (podmioty + osoby, karta Edge of the Empire, ukryte cechy 1–10). W porcie siedziby firmy
// co 2 dni świata zatrzymuje się kilku kapitanów; każdy stoi 1–3 takie okresy i odlatuje. Losowanie jest
// deterministyczne (crc32 z planety, okresu i numeru), więc wszyscy gracze widzą tych samych; do bazy trafia
// dopiero zatrudniony (ttd_kapitanowie, klucz „planeta|okres|nr” — zatrudniony znika z portu).
// Do bonusów statku liczą się tylko: Astronawigacja (skok), Pilotaż kosmiczny (wznoszenie i dolot),
// Przywództwo (załadunek i rozładunek), Negocjacje (ceny handlu, opłaty frachtu), Mechanika (utrzymanie).

const TTD_PORT_OKRES_S = 172800;   // co 2 dni świata nowa grupa kapitanów w porcie
const TTD_UMIEJ_BONUSOWE = ['astronawigacja' => 'Astronawigacja', 'pilotaz_kosm' => 'Pilotaż (kosmiczny)',
    'przywodztwo' => 'Przywództwo', 'negocjacje' => 'Negocjacje', 'mechanika' => 'Mechanika'];
const TTD_UMIEJ_INNE = ['percepcja', 'komputery', 'w_rubieze', 'czujnosc', 'opanowanie', 'w_jadro', 'bron_lekka', 'dyscyplina', 'w_polswiatek', 'oszustwo'];

function ttd_kapitanowie_dostepni(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT 1 FROM ttd_kapitanowie LIMIT 0'); polaczenie_bazy()->query('SELECT ladunek_s FROM ttd_trasy LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function ttd_los(string $klucz, string $co, int $n): int
{
    return $n <= 1 ? 0 : (int) (crc32($klucz . '|' . $co) % $n);
}

// Mnożniki i dodatki ze statku z kapitanem. Bez kapitana — wszystko neutralne.
function ttd_bonusy(?array $umiejetnosci): array
{
    $r = [];
    foreach (array_keys(TTD_UMIEJ_BONUSOWE) as $k) {
        $u = $umiejetnosci[$k] ?? 0;
        $r[$k] = max(0, min(5, (int) (is_array($u) ? ($u['ranga'] ?? 0) : $u)));
    }
    return ['rangi' => $r,
        'skok' => 1 - 0.06 * $r['astronawigacja'],        // do −30% czasu skoku
        'wzlot' => 1 - 0.08 * $r['pilotaz_kosm'],          // do −40% wznoszenia i dolotu
        'ladunek' => 1 - 0.08 * $r['przywodztwo'],         // do −40% załadunku i rozładunku
        'cena' => 0.06 * $r['negocjacje'],                 // handel: różnica cen większa o 6% na rangę
        'fracht' => 0.03 * $r['negocjacje'],               // nadawcy oddają o 3 pkt % więcej różnicy cen na rangę
        'utrzymanie' => 1 - 0.05 * $r['mechanika']];       // do −25% utrzymania statku
}

// Słowniki generatora NPC (gatunki, populacja planety, imiona) — te same co w śledztwach (gen_*).
function ttd_gen_pule(int $planetaId): array
{
    static $p = [];
    if (isset($p[$planetaId])) return $p[$planetaId];
    $db = polaczenie_bazy();
    $w = ['gatunki' => [], 'populacja' => [], 'imiona' => []];
    try {
        foreach ($db->query('SELECT * FROM gen_gatunki')->fetchAll(PDO::FETCH_ASSOC) as $g) $w['gatunki'][$g['kod']] = $g;
        $q = $db->prepare('SELECT gatunek_kod AS kod, waga FROM gen_populacja WHERE planeta_id = ?');
        $q->execute([$planetaId]);
        $w['populacja'] = $q->fetchAll(PDO::FETCH_ASSOC);
        $w['imiona'] = $db->query("SELECT gatunek_kod, plec, rodzaj, wartosc FROM gen_imiona WHERE rodzaj IN ('imie','nazwisko') ORDER BY id")->fetchAll(PDO::FETCH_ASSOC);
    } catch (Throwable $e) { /* bez tabel generatora — zapas niżej */ }
    if (!$w['gatunki']) $w['gatunki'] = ['czlowiek' => ['kod' => 'czlowiek', 'nazwa' => 'Człowiek', 'krzepa' => 2, 'zwinnosc' => 2, 'intelekt' => 2, 'spryt' => 2, 'wola' => 2, 'prezencja' => 2]];
    if (!$w['populacja']) $w['populacja'] = array_map(fn($k) => ['kod' => $k, 'waga' => $k === 'czlowiek' ? 6 : 1], array_keys($w['gatunki']));
    return $p[$planetaId] = $w;
}

function ttd_gen_nazwa(array $imiona, string $klucz, string $rodzaj, string $gatunek, string $plec, array $zapas): string
{
    $pasuje = array_values(array_filter($imiona, fn($x) => $x['rodzaj'] === $rodzaj && ($x['gatunek_kod'] === $gatunek || $x['gatunek_kod'] === null)
        && ($x['plec'] === $plec || $x['plec'] === 'n')));
    if (!$pasuje) $pasuje = array_values(array_filter($imiona, fn($x) => $x['rodzaj'] === $rodzaj));
    if (!$pasuje) return $zapas[ttd_los($klucz, $rodzaj, count($zapas))];
    return (string) $pasuje[ttd_los($klucz, $rodzaj, count($pasuje))]['wartosc'];
}

// Jeden kapitan z portu: karta EotE, ukryte cechy, pensja, czas pobytu.
function ttd_kapitan_losuj(string $planeta, int $planetaId, int $okres, int $nr): array
{
    $klucz = "{$planeta}|{$okres}|{$nr}";
    $pule = ttd_gen_pule($planetaId);
    $suma = array_sum(array_map(fn($x) => (int) $x['waga'], $pule['populacja'])) ?: 1;
    $los = ttd_los($klucz, 'gatunek', $suma);
    $gKod = (string) $pule['populacja'][0]['kod'];
    foreach ($pule['populacja'] as $x) { $los -= (int) $x['waga']; if ($los < 0) { $gKod = (string) $x['kod']; break; } }
    $g = $pule['gatunki'][$gKod] ?? reset($pule['gatunki']);
    $droid = str_contains(mb_strtolower((string) ($g['nazwa'] ?? $gKod)), 'droid');
    $plec = $droid ? 'n' : (ttd_los($klucz, 'plec', 2) ? 'k' : 'm');
    $imie = ttd_gen_nazwa($pule['imiona'], $klucz, 'imie', $gKod, $plec, ['Tarn', 'Vessa', 'Orrin', 'Kaela', 'Drey', 'Mira', 'Juno', 'Brask']);
    $nazwisko = ttd_gen_nazwa($pule['imiona'], $klucz, 'nazwisko', $gKod, $plec, ['Vel', 'Okaro', 'Draven', 'Sund', 'Marek', 'Tholl', 'Rhee', 'Kast']);
    $poziom = 1 + [0, 0, 0, 1, 1, 1, 2, 2, 3, 4][ttd_los($klucz, 'poziom', 10)];
    $cechy = [];
    foreach (['krzepa', 'zwinnosc', 'intelekt', 'spryt', 'wola', 'prezencja'] as $c) $cechy[$c] = max(1, min(5, (int) ($g[$c] ?? 2)));
    $plus = ['intelekt', 'zwinnosc', 'prezencja'][ttd_los($klucz, 'cecha', 3)];
    $cechy[$plus] = min(5, $cechy[$plus] + 1);
    $um = [];
    foreach (array_keys(TTD_UMIEJ_BONUSOWE) as $k) {
        $r = min(5, ttd_los($klucz, 'u:' . $k, $poziom + 2));
        if ($r) $um[$k] = ['ranga' => $r];
    }
    if (!$um) $um['astronawigacja'] = ['ranga' => 1];
    for ($i = 0; $i < 2; $i++) {
        $k = TTD_UMIEJ_INNE[ttd_los($klucz, 'inna' . $i, count(TTD_UMIEJ_INNE))];
        $um[$k] ??= ['ranga' => 1 + ttd_los($klucz, 'inna_r' . $i, 2)];
    }
    // Umiejętność obronna (piraci, api/ttd_piraci.php): każdy kapitan ma co najmniej jedną.
    $um[TTD_UMIEJ_OBRONA[ttd_los($klucz, 'obrona', count(TTD_UMIEJ_OBRONA))]] ??= ['ranga' => 1 + ttd_los($klucz, 'obrona_r', 2)];
    $rB = ttd_bonusy($um)['rangi'];
    $ukryte = [
        'pilotaz' => 2 * $rB['pilotaz_kosm'] + 1 + ttd_los($klucz, 's1', 2), 'dowodzenie' => 2 * $rB['przywodztwo'] + 1 + ttd_los($klucz, 's2', 2),
        'taktyka' => 2 + ttd_los($klucz, 's3', 5), 'zarzadzanie' => 2 + ttd_los($klucz, 's4', 5), 'logistyka' => 2 * $rB['astronawigacja'] + 1 + ttd_los($klucz, 's5', 2),
        'lojalnosc' => 3 + ttd_los($klucz, 's6', 6), 'konspiracja' => 1 + ttd_los($klucz, 's7', 5), 'handel' => 2 * $rB['negocjacje'] + 1 + ttd_los($klucz, 's8', 2)];
    foreach ($ukryte as &$v) $v = max(1, min(10, $v));
    unset($v);
    $pensja = 16 + 12 * array_sum($rB) + 6 * $poziom; // kr na dobę
    $pobyt = 1 + ttd_los($klucz, 'pobyt', 3);
    $najlepsza = array_keys($rB, max($rB))[0];
    $opis = ['astronawigacja' => 'Zna skróty przez nadprzestrzeń.', 'pilotaz_kosm' => 'Pewna ręka przy starcie i dokowaniu.',
        'przywodztwo' => 'Załoga słucha go bez gadania.', 'negocjacje' => 'Z każdym kupcem dobije targu.',
        'mechanika' => 'Sam łata statek między kursami.'][$najlepsza];
    $wiek = 24 + ttd_los($klucz, 'wiek', 42);
    $pelne = trim("{$imie} {$nazwisko}");
    $karta = ['wersja' => 1, 'tryb' => 'rywal', 'imie' => $pelne, 'gatunek' => $gKod, 'kariera' => '', 'specjalizacje' => [],
        'cechy' => $cechy, 'umiejetnosci' => $um, 'talenty' => [], 'grupa' => 3, 'pd' => ['zdobyte' => 0], 'kredyty' => 200 * $poziom,
        'zobowiazanie' => null, 'motywacja' => ['typ' => '', 'szczegol' => '', 'opis' => ''], 'bronie' => [],
        'pancerz' => ['nazwa' => 'Ciężkie ubranie', 'pancerz' => 1, 'obrona' => 0], 'ekwipunek' => 'komlink, datapad nawigacyjny',
        'wyglad' => ['wiek' => (string) $wiek, 'plec' => ['m' => 'mężczyzna', 'k' => 'kobieta', 'n' => ''][$plec], 'wzrost' => '', 'opis' => ''],
        'planeta' => $planeta, 'historia' => ['pochodzenie' => '', 'historia' => '', 'charakter' => $opis, 'cele' => '', 'kontakty' => ''],
        'pochodne' => ['rany' => null, 'wysilek' => null, 'pancerz' => null, 'obrona_w' => null, 'obrona_d' => null],
        'notatki_mg' => 'Kapitan transportowca z portu ' . $planeta . ' (OPEN TTD).', 'rola' => 'Kapitan transportowca'];
    return ['klucz' => $klucz, 'imie' => $pelne, 'gatunek' => (string) ($g['nazwa'] ?? $gKod), 'plec' => $plec, 'wiek' => $wiek, 'poziom' => $poziom,
        'cechy' => $cechy, 'umiejetnosci' => array_map(fn($x) => (int) $x['ranga'], $um), 'opis' => $opis,
        'pensja_kr_doba' => $pensja, 'zaliczka_kr' => 10 * $pensja, 'odlot_s' => ($okres + $pobyt) * TTD_PORT_OKRES_S,
        'karta' => $karta, 'ukryte' => $ukryte];
}

// Kapitanowie, którzy teraz stoją w porcie planety (bez już zatrudnionych).
function ttd_kapitanowie_w_porcie(array $planeta, int $teraz): array
{
    $okres = intdiv($teraz, TTD_PORT_OKRES_S);
    $zajete = [];
    if (ttd_kapitanowie_dostepni()) {
        $q = polaczenie_bazy()->prepare('SELECT klucz FROM ttd_kapitanowie WHERE planeta = ?');
        $q->execute([$planeta['nazwa']]);
        $zajete = array_flip($q->fetchAll(PDO::FETCH_COLUMN));
    }
    $w = [];
    for ($o = $okres - 2; $o <= $okres; $o++) {
        $ile = 2 + ttd_los($planeta['nazwa'] . '|' . $o, 'ile', 3);
        for ($n = 0; $n < $ile; $n++) {
            $k = ttd_kapitan_losuj($planeta['nazwa'], (int) $planeta['id'], $o, $n);
            if ($k['odlot_s'] > $teraz && !isset($zajete[$k['klucz']])) $w[] = $k;
        }
    }
    return $w;
}

function ttd_kapitan_publiczny(array $k): array
{
    $b = ttd_bonusy($k['umiejetnosci']);
    unset($k['karta'], $k['ukryte']);
    return $k + ['bonusy' => ttd_bonusy_opis($b)];
}

function ttd_bonusy_opis(array $b): array
{
    $w = [];
    if ($b['skok'] < 1) $w[] = 'skok −' . round((1 - $b['skok']) * 100) . '%';
    if ($b['wzlot'] < 1) $w[] = 'wznoszenie i dolot −' . round((1 - $b['wzlot']) * 100) . '%';
    if ($b['ladunek'] < 1) $w[] = 'załadunek −' . round((1 - $b['ladunek']) * 100) . '%';
    if ($b['cena'] > 0) $w[] = 'zysk z handlu +' . round($b['cena'] * 100) . '%, fracht +' . round($b['fracht'] * 100) . ' pkt';
    if ($b['utrzymanie'] < 1) $w[] = 'utrzymanie −' . round((1 - $b['utrzymanie']) * 100) . '%';
    return $w;
}

// ---------- Unikaty: wymagania przewozu (migracja 106) ----------
// Towary unikalne (bakta, koaksjum, klejnoty corusca…) wozi się małymi, szybkimi jednostkami z doświadczonym kapitanem:
// gosp_towary.ladunek_max_t — najwyżej tyle ton na jeden kurs, kapitan_min_ranga — minimalna ranga Pilotażu kosmicznego
// albo Astronawigacji kapitana statku (EotE). Bez migracji 106 towar nie ma wymagań.
function ttd_wymagania_towaru(string $kod): array
{
    static $pamiec = [];
    if (isset($pamiec[$kod])) return $pamiec[$kod];
    $w = ['unikat' => false, 'ladunek_max_t' => null, 'kapitan_min_ranga' => 0, 'warunki' => '', 'nazwa' => $kod];
    try {
        $q = polaczenie_bazy()->prepare('SELECT nazwa, unikat, ladunek_max_t, kapitan_min_ranga, warunki_transportu FROM gosp_towary WHERE kod = ?');
        $q->execute([$kod]);
        $r = $q->fetch(PDO::FETCH_ASSOC);
        if ($r) $w = ['unikat' => (bool) $r['unikat'], 'ladunek_max_t' => $r['ladunek_max_t'] === null ? null : (float) $r['ladunek_max_t'],
            'kapitan_min_ranga' => (int) $r['kapitan_min_ranga'], 'warunki' => (string) $r['warunki_transportu'], 'nazwa' => (string) $r['nazwa']];
    } catch (Throwable $e) { /* przed migracją 106: bez wymagań */ }
    return $pamiec[$kod] = $w;
}

// Ranga kapitana statku liczona do przewozu: wyższa z Pilotażu kosmicznego i Astronawigacji; null — statek bez kapitana.
function ttd_ranga_przewozu(string $fid, string $sid): ?int
{
    $k = ttd_kapitan_statku($fid, $sid);
    if (!$k) return null;
    return max((int) ($k['bonusy']['rangi']['pilotaz_kosm'] ?? 0), (int) ($k['bonusy']['rangi']['astronawigacja'] ?? 0));
}

// null — statek może wozić towar; inaczej powód odmowy. $kapitan: sprawdzać też rangę kapitana (przy uruchomieniu trasy).
function ttd_sprawdz_przewoz(string $fid, string $sid, string $towar, float $ilosc, bool $kapitan): ?string
{
    $w = ttd_wymagania_towaru($towar);
    if ($w['ladunek_max_t'] !== null && $ilosc > $w['ladunek_max_t']) {
        $max = rtrim(rtrim(number_format($w['ladunek_max_t'], 1, ',', ' '), '0'), ',');
        return "{$w['nazwa']}: najwyżej {$max} t na jeden kurs — to towar dla małych, szybkich jednostek.";
    }
    if ($kapitan && $w['kapitan_min_ranga'] > 0) {
        $r = ttd_ranga_przewozu($fid, $sid);
        if ($r === null) return "{$w['nazwa']}: statek potrzebuje kapitana z Pilotażem kosmicznym albo Astronawigacją co najmniej {$w['kapitan_min_ranga']} — zatrudnij go w porcie siedziby firmy.";
        if ($r < $w['kapitan_min_ranga']) return "{$w['nazwa']}: kapitan ma rangę {$r}, a ten ładunek wymaga co najmniej {$w['kapitan_min_ranga']} (Pilotaż kosmiczny albo Astronawigacja).";
    }
    return null;
}

// Kapitan statku — każdy statek ma kapitana:
//  • premium — zatrudniony w porcie siedziby firmy (ttd_kapitanowie): własna karta EotE, wyższe rangi, pensja;
//  • z przydziału — gdy nikogo nie zatrudniono: zwykły kapitan stały dla statku (losowany z firmy i statku),
//    rangi 0–1, bez osobnej pensji (wliczony w utrzymanie statku). Wystarczy do zwykłych ładunków i części unikatów.
// $t — chwila świata (domyślnie teraz): kapitan premium prowadzi statek dopiero od wejścia na pokład (migracja 108);
// wcześniej — kapitan z przydziału, z informacją, kto czeka w porcie (czeka).
function ttd_kapitan_statku(string $fid, string $sid, ?int $t = null): ?array
{
    if ($sid === '') return null;
    $k = "$fid|$sid";
    global $ttd_kapitanowie_pamiec;
    $ttd_kapitanowie_pamiec ??= [];
    $pamiec = &$ttd_kapitanowie_pamiec;
    if (!array_key_exists($k, $pamiec)) {
        $pamiec[$k] = null;
        if (ttd_kapitanowie_dostepni()) {
            $kol = ttd_kol_poklad() ? ', k.przydzielono_s, k.na_pokladzie_od_s' : '';
            $q = polaczenie_bazy()->prepare("SELECT k.osoba_id, k.pensja_kr_doba, k.planeta, p.nazwa{$kol} FROM ttd_kapitanowie k JOIN podmioty p ON p.id = k.osoba_id
                WHERE k.firma_id = ? AND k.statek_id = ? AND k.zwolniony = 0 LIMIT 1");
            $q->execute([$fid, $sid]);
            $r = $q->fetch(PDO::FETCH_ASSOC);
            if ($r) {
                $karta = function_exists('eote_npc_odczytaj') ? eote_npc_odczytaj((int) $r['osoba_id']) : null;
                $pamiec[$k] = ['osoba_id' => (int) $r['osoba_id'], 'imie' => $r['nazwa'], 'pensja_kr_doba' => (int) $r['pensja_kr_doba'],
                    'planeta' => (string) $r['planeta'], 'przydzielono_s' => isset($r['przydzielono_s']) ? (int) $r['przydzielono_s'] : null,
                    // bez migracji 108 — przydzielony kapitan jest od razu na pokładzie
                    'na_pokladzie_od_s' => $kol ? ($r['na_pokladzie_od_s'] === null ? null : (int) $r['na_pokladzie_od_s']) : 0,
                    'bonusy' => ttd_bonusy((array) ($karta['umiejetnosci'] ?? [])), 'eote' => ttd_kapitan_eote((int) $r['osoba_id'], $karta)];
            }
        }
    }
    $r = $pamiec[$k];
    $t ??= czas_teraz();
    if ($r && $r['na_pokladzie_od_s'] !== null && $r['na_pokladzie_od_s'] <= $t) {
        return ['osoba_id' => $r['osoba_id'], 'imie' => $r['imie'], 'pensja_kr_doba' => $r['pensja_kr_doba'], 'premium' => true,
            'na_pokladzie_od_s' => $r['na_pokladzie_od_s'], 'bonusy' => $r['bonusy'], 'eote' => $r['eote']];
    }
    return ttd_kapitan_przydzial($fid, $sid) + ['czeka' => $r ? ['osoba_id' => $r['osoba_id'], 'imie' => $r['imie'], 'planeta' => $r['planeta'],
        'przydzielono_s' => $r['przydzielono_s']] : null];
}

function ttd_kapitan_pamiec_wyczysc(): void
{
    global $ttd_kapitanowie_pamiec;
    $ttd_kapitanowie_pamiec = [];
}

function ttd_kol_poklad(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            polaczenie_bazy()->query('SELECT na_pokladzie_od_s, przydzielono_s FROM ttd_kapitanowie LIMIT 0');
            polaczenie_bazy()->query('SELECT przelicz_od_s FROM ttd_trasy LIMIT 0');
            $jest = true;
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// ---------- Gdzie jest statek (te same cykle co rozliczanie i mapa_ttd.js fazaStatku) ----------
// Aktywna trasa statku z nazwami planet A i B albo null.
function ttd_trasa_statku(string $fid, string $sid): ?array
{
    if (!ttd_dostepna() || !ttd_etap2()) return null;
    $q = polaczenie_bazy()->prepare("SELECT t.*, pa.nazwa AS a_nazwa, pb.nazwa AS b_nazwa FROM ttd_trasy t
        JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b
        WHERE t.firma_id = ? AND t.statek_id = ? AND t.status = 'aktywna' AND t.start_s IS NOT NULL LIMIT 1");
    $q->execute([$fid, $sid]);
    return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}

// [start cyklu, załadunek na A, lot, obieg, rozładunek na B, załadunek powrotny na B, rozładunek powrotny na A].
// Rozładunek osobno od SQL/011 (wcześniej jak załadunek); dwa ostatnie to 0, gdy statek wraca pusty.
function ttd_cykl_parametry(array $t): array
{
    $L = (int) ($t['ladunek_s'] ?? 0) ?: TTD_LADUNEK_S;
    $U = (int) ($t['rozladunek_s'] ?? 0) ?: $L;
    $F = max(1, (int) $t['lot_s']);
    $PL = ttd_powrot($t) ? ((int) ($t['p_ladunek_s'] ?? 0) ?: TTD_LADUNEK_S) : 0;
    $PU = ttd_powrot($t) ? ((int) ($t['p_rozladunek_s'] ?? 0) ?: TTD_LADUNEK_S) : 0;
    $T = (int) $t['obieg_s'] ?: 2 * $F + $L + $U + $PL + $PU;
    return [(int) $t['start_s'], $L, $F, $T, $U, $PL, $PU];
}

// Najwcześniejsza chwila ≥ $od, w której statek trasy stoi w porcie $planeta (załadunek na A, rozładunek na B);
// null — trasa nie zawija do tego portu.
function ttd_w_porcie_od(array $t, string $planeta, int $od): ?int
{
    [$S, $L, $F, $T, $U, $PL, $PU] = ttd_cykl_parametry($t);
    $p = mb_strtolower($planeta);
    $okna = [];
    if ($p === mb_strtolower($t['a_nazwa'])) $okna[] = [0, $L];          // załadunek: [p0, p0 + L)
    if ($p === mb_strtolower($t['a_nazwa']) && $PU) $okna[] = [$T - $PU, $PU];   // rozładunek ładunku powrotnego
    if ($p === mb_strtolower($t['b_nazwa'])) $okna[] = [$L + $F, $U + $PL];      // rozładunek i załadunek powrotny na B
    $w = null;
    foreach ($okna as [$o, $dl]) {
        if ($od < $S + $o) { $x = $S + $o; }
        else {
            $p0 = $S + intdiv($od - $S - $o, $T) * $T + $o;
            $x = $od < $p0 + $dl ? $od : $p0 + $T;
        }
        $w = $w === null ? $x : min($w, $x);
    }
    return $w;
}

// Początek pierwszego cyklu trasy (start załadunku na A) nie wcześniej niż $x.
function ttd_cykl_od(array $t, int $x): int
{
    [$S, , , $T] = ttd_cykl_parametry($t);
    return $x <= $S ? $S : $S + (int) ceil(($x - $S) / $T) * $T;
}

// Postój statku bez trasy (planeta z floty firmy).
function ttd_postoj_statku(string $fid, string $sid): string
{
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        if ((string) $f['id'] !== $fid) continue;
        $s = ttd_statek_firmy($f, $sid);
        return (string) ($s['planeta'] ?? '');
    }
    return '';
}

// Port, w którym statek stoi w chwili $x, albo najbliższy, do którego leci (tam zejdzie kapitan).
function ttd_port_statku(string $fid, string $sid, int $x): string
{
    $t = ttd_trasa_statku($fid, $sid);
    if (!$t) return ttd_postoj_statku($fid, $sid);
    [$S, $L, $F, $T, $U, $PL] = ttd_cykl_parametry($t);
    if ($x < $S) return (string) $t['a_nazwa'];                     // dolot na A
    $c = ($x - $S) % $T;
    if ($c < $L) return (string) $t['a_nazwa'];                    // załadunek
    if ($c < $L + $F + $U + $PL) return (string) $t['b_nazwa'];    // lot do B, rozładunek i załadunek powrotny
    return (string) $t['a_nazwa'];                                 // powrót na A
}

// Kiedy kapitan czekający na planecie $planeta wejdzie na pokład statku (od chwili $od); null — statek tam nie zawija.
function ttd_kiedy_na_poklad(string $fid, string $sid, string $planeta, int $od): ?int
{
    $t = ttd_trasa_statku($fid, $sid);
    if ($t) return ttd_w_porcie_od($t, $planeta, $od);
    return mb_strtolower(ttd_postoj_statku($fid, $sid)) === mb_strtolower($planeta) && $planeta !== '' ? $od : null;
}

// Wejście na pokład: kapitanowie przydzieleni do statków, którzy jeszcze czekają w portach — jeśli statek był już w ich
// porcie, wchodzą na pokład w tej chwili; trasa dostaje nowe czasy od najbliższego cyklu na A.
function ttd_kapitanowie_zaokretuj(int $teraz): void
{
    $db = polaczenie_bazy();
    $q = $db->query('SELECT osoba_id, firma_id, statek_id, planeta, przydzielono_s, zatrudniono_s FROM ttd_kapitanowie
        WHERE statek_id IS NOT NULL AND zwolniony = 0 AND na_pokladzie_od_s IS NULL');
    $zmiana = false;
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $k) {
        $od = (int) ($k['przydzielono_s'] ?? $k['zatrudniono_s']);
        $tb = ttd_kiedy_na_poklad((string) $k['firma_id'], (string) $k['statek_id'], (string) $k['planeta'], $od);
        if ($tb === null || $tb > $teraz) continue;
        $db->prepare('UPDATE ttd_kapitanowie SET na_pokladzie_od_s = ? WHERE osoba_id = ?')->execute([$tb, (int) $k['osoba_id']]);
        ttd_zaplanuj_przeliczenie((string) $k['firma_id'], (string) $k['statek_id'], $tb);
        $qn = $db->prepare('SELECT nazwa FROM podmioty WHERE id = ?');
        $qn->execute([(int) $k['osoba_id']]);
        ttd_powiadom_firme((string) $k['firma_id'], 'ttd', 'Kapitan na pokładzie',
            ($qn->fetchColumn() ?: 'Kapitan') . ' wszedł na pokład statku ' . ttd_nazwa_statku((string) $k['firma_id'], (string) $k['statek_id'])
            . ' na ' . $k['planeta'] . ' i poprowadzi go od najbliższego kursu.');
        $zmiana = true;
    }
    if ($zmiana) ttd_kapitan_pamiec_wyczysc();
}

// Nowe czasy kursu (zmiana kapitana) od początku najbliższego cyklu na A po chwili $x.
function ttd_zaplanuj_przeliczenie(string $fid, string $sid, int $x): void
{
    $t = ttd_trasa_statku($fid, $sid);
    if (!$t) return;
    $g = ttd_cykl_od($t, $x);
    polaczenie_bazy()->prepare('UPDATE ttd_trasy SET przelicz_od_s = LEAST(COALESCE(przelicz_od_s, ?), ?) WHERE id = ?')->execute([$g, $g, (int) $t['id']]);
}

// Kapitan schodzi ze statku (inny przydział albo zwolnienie): zostaje w porcie, w którym statek stoi albo do którego leci;
// jeśli był na pokładzie, trasa wraca do czasów kapitana z przydziału od najbliższego cyklu na A.
function ttd_kapitan_zejscie(int $osoba, int $teraz): void
{
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT firma_id, statek_id, planeta, na_pokladzie_od_s FROM ttd_kapitanowie WHERE osoba_id = ?');
    $q->execute([$osoba]);
    $k = $q->fetch(PDO::FETCH_ASSOC);
    if (!$k || $k['statek_id'] === null) return;
    $planeta = (string) $k['planeta'];
    if ($k['na_pokladzie_od_s'] !== null && (int) $k['na_pokladzie_od_s'] <= $teraz) {
        $planeta = ttd_port_statku((string) $k['firma_id'], (string) $k['statek_id'], $teraz) ?: $planeta;
        ttd_zaplanuj_przeliczenie((string) $k['firma_id'], (string) $k['statek_id'], $teraz);
    }
    $db->prepare('UPDATE ttd_kapitanowie SET statek_id = NULL, planeta = ?, przydzielono_s = NULL, na_pokladzie_od_s = NULL WHERE osoba_id = ?')
        ->execute([$planeta, $osoba]);
    ttd_kapitan_pamiec_wyczysc();
}

// Nowe czasy kursu od chwili $g (początek cyklu na A) z kapitanem, który wtedy prowadzi statek. Najpierw stary rytm musi
// być rozliczony do $g (wszystkie kursy z rozładunkiem przed $g), inaczej czeka na kolejne rozliczenie.
function ttd_przekotwicz(int $id, int $g): void
{
    $db = polaczenie_bazy();
    $q = $db->prepare("SELECT t.*, pa.nazwa AS a_nazwa, pa.x AS ax, pa.y AS ay, pb.nazwa AS b_nazwa, pb.x AS bx, pb.y AS by_ FROM ttd_trasy t
        JOIN mapa_planety pa ON pa.id = t.planeta_a JOIN mapa_planety pb ON pb.id = t.planeta_b WHERE t.id = ? AND t.status = 'aktywna'");
    $q->execute([$id]);
    $t = $q->fetch(PDO::FETCH_ASSOC);
    if (!$t || $t['start_s'] === null) { $db->prepare('UPDATE ttd_trasy SET przelicz_od_s = NULL WHERE id = ?')->execute([$id]); return; }
    [$S, $L, $F, $T, $U] = ttd_cykl_parametry($t);
    // Rozliczanie przesuwa start_s na początek każdego następnego cyklu (czasy portu liczone od nowa), więc:
    // $g ≤ S — cykl od S jeszcze się nie zaczął albo właśnie zaczyna: nowe czasy od S;
    // S < g < dostawa — ten sam cykl (g to jego początek); g ≥ dostawa — kurs od S czeka na rozliczenie.
    $S += (int) $t['cykle_od_startu'] * $T;
    if (ttd_powrot($t)) {
        // Trasa w dwie strony przelicza czasy sama na początku każdego cyklu (ttd_rozlicz). Tu zostaje tylko cykl, który
        // zaczął się dokładnie w chwili $g i nie rozliczył jeszcze kursu na B; w pozostałych nie ma czego zmieniać.
        if ($g < $S || $g > $S || !empty($t['noga'])) { $db->prepare('UPDATE ttd_trasy SET przelicz_od_s = NULL WHERE id = ?')->execute([$id]); return; }
    } elseif ($g >= $S + $L + $F + $U) return;
    $kotwica = max($g, $S);
    $firma = null;
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) if ((string) $f['id'] === $t['firma_id']) $firma = $f;
    $statek = $firma ? ttd_statek_firmy($firma, $t['statek_id']) : null;
    if (!$statek) return;
    $kap = ttd_kapitan_statku($t['firma_id'], $t['statek_id'], $g);
    $cz = ttd_czasy_cyklu($t, $statek, $kap['bonusy'] ?? null, $kotwica);
    $cz = ttd_piraci_plan($t, $statek, $cz, $kotwica, empty($t['noga']) ? [0, 1] : [1]);
    ttd_piraci_zapisz($t, $cz, $kotwica);
    $kolDolot = ttd_kol_dolot() ? ', dolot_z = NULL, dolot_od_s = NULL' : '';
    $kolU = (ttd_kol_rozladunek() ? ', rozladunek_s = ' . (int) $cz['rozladunek_s'] : '') . ttd_sql_powrot($cz);
    $komunikat = !empty($kap['premium']) ? "Kapitan {$kap['imie']} prowadzi statek — nowe czasy kursu." : 'Statek prowadzi kapitan z przydziału — czasy kursu przeliczone.';
    $db->prepare("UPDATE ttd_trasy SET start_s = ?, obieg_s = ?, lot_s = ?, ladunek_s = ?{$kolU}, cykle_od_startu = 0, przelicz_od_s = NULL{$kolDolot}, komunikat = ? WHERE id = ?")
        ->execute([$kotwica, $cz['obieg_s'], $cz['lot_s'], $cz['ladunek_s'], $komunikat, $id]);
}

// Kapitan z przydziału: imię i rangi stałe dla statku (z sumy kontrolnej firmy i statku), bez zapisu w bazie.
function ttd_kapitan_przydzial(string $fid, string $sid): array
{
    if ($a = ttd_najety($sid)) return ['osoba_id' => null, 'imie' => $a['imie'], 'pensja_kr_doba' => $a['stawka'], 'premium' => false, 'bonusy' => ttd_bonusy($a['rangi']),
        'eote' => ttd_kapitan_karta_z_rang('armator|' . $a['klucz'], (array) $a['rangi'])];
    $imiona = ['Tarn', 'Vessa', 'Orrin', 'Kaela', 'Drey', 'Mira', 'Juno', 'Brask', 'Hesk', 'Lorra', 'Cade', 'Nyla', 'Fenn', 'Rhee', 'Jorus', 'Talia'];
    $nazwiska = ['Varn', 'Okkar', 'Dellis', 'Rook', 'Sabine', 'Torvin', 'Malk', 'Feyl', 'Arrandas', 'Krell', 'Dunn', 'Voss', 'Hallik', 'Brenn'];
    $h = crc32("kapitan|$fid|$sid");
    $druga = ['przywodztwo', 'negocjacje', 'mechanika'][($h >> 8) % 3];
    $rangi = ['astronawigacja' => 1, 'pilotaz_kosm' => ($h >> 4) % 2, $druga => 1];
    return ['osoba_id' => null, 'imie' => $imiona[$h % count($imiona)] . ' ' . $nazwiska[($h >> 12) % count($nazwiska)],
        'pensja_kr_doba' => 0, 'premium' => false, 'bonusy' => ttd_bonusy($rangi), 'eote' => ttd_kapitan_karta_z_rang("kapitan|$fid|$sid", $rangi)];
}

// Kapitan do pokazania graczowi (lista tras, flota): imię, premium, rangi i opis bonusów.
function ttd_kapitan_opis(string $fid, string $sid): ?array
{
    $k = ttd_kapitan_statku($fid, $sid);
    if (!$k) return null;
    return ['imie' => $k['imie'], 'premium' => !empty($k['premium']), 'osoba_id' => $k['osoba_id'], 'pensja_kr_doba' => (int) $k['pensja_kr_doba'],
        'rangi' => $k['bonusy']['rangi'], 'bonusy' => ttd_bonusy_opis($k['bonusy']),
        'czeka' => !empty($k['czeka']) ? ttd_kapitan_czeka($fid, $sid, $k['czeka']) : null];
}

// Kapitan premium przydzielony do statku, który jeszcze czeka w porcie: gdzie i kiedy wejdzie na pokład (null — statek tam nie zawija).
function ttd_kapitan_czeka(string $fid, string $sid, array $c): array
{
    $teraz = czas_teraz();
    return ['imie' => $c['imie'], 'osoba_id' => $c['osoba_id'], 'planeta' => $c['planeta'],
        'na_poklad_s' => ttd_kiedy_na_poklad($fid, $sid, (string) $c['planeta'], max($teraz, (int) ($c['przydzielono_s'] ?? $teraz)))];
}

// Zatrudnieni kapitanowie firmy (z kartami, do panelu Firma).
function ttd_kapitanowie_firmy(string $fid): array
{
    if (!ttd_kapitanowie_dostepni()) return [];
    $q = polaczenie_bazy()->prepare('SELECT k.*, p.nazwa FROM ttd_kapitanowie k JOIN podmioty p ON p.id = k.osoba_id
        WHERE k.firma_id = ? AND k.zwolniony = 0 ORDER BY k.zatrudniono_s');
    $q->execute([$fid]);
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $karta = function_exists('eote_npc_odczytaj') ? eote_npc_odczytaj((int) $r['osoba_id']) : null;
        $um = [];
        foreach ((array) ($karta['umiejetnosci'] ?? []) as $kk => $v) $um[$kk] = (int) (is_array($v) ? ($v['ranga'] ?? 0) : $v);
        $w[] = ['osoba_id' => (int) $r['osoba_id'], 'imie' => $r['nazwa'], 'statek_id' => $r['statek_id'], 'pensja_kr_doba' => (int) $r['pensja_kr_doba'],
            'planeta' => $r['planeta'], 'zatrudniono_s' => (int) $r['zatrudniono_s'], 'gatunek' => (string) ($karta['gatunek'] ?? ''),
            'wiek' => (string) ($karta['wyglad']['wiek'] ?? ''), 'cechy' => $karta['cechy'] ?? null, 'umiejetnosci' => $um,
            'opis' => (string) ($karta['historia']['charakter'] ?? ''), 'bonusy' => ttd_bonusy_opis(ttd_bonusy($um))];
        // Migracja 108: przydzielony, ale czeka w porcie na statek — kiedy wejdzie na pokład.
        $i = count($w) - 1;
        $w[$i]['na_pokladzie'] = $r['statek_id'] !== null && (!array_key_exists('na_pokladzie_od_s', $r) || $r['na_pokladzie_od_s'] !== null);
        $w[$i]['na_poklad_s'] = $r['statek_id'] !== null && !$w[$i]['na_pokladzie']
            ? ttd_kiedy_na_poklad($fid, (string) $r['statek_id'], (string) $r['planeta'], max(czas_teraz(), (int) ($r['przydzielono_s'] ?? 0))) : null;
    }
    return $w;
}

// Po zmianie kapitana statku działająca trasa liczy czasy od nowa (cykl zaczyna się teraz, na planecie załadunku).
function ttd_przelicz_trase_statku(string $fid, string $sid): void
{
    if (!ttd_etap2()) return;
    $q = polaczenie_bazy()->prepare("SELECT id FROM ttd_trasy WHERE firma_id = ? AND statek_id = ? AND status = 'aktywna'");
    $q->execute([$fid, $sid]);
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $id) ttd_uruchom((int) $id, true);
}

// Przydział zatrudnionego kapitana do statku ('' — rezerwa). Poprzedni kapitan premium statku schodzi do rezerwy.
function ttd_kapitan_na_statek(string $fid, int $osoba, string $sid, string $stary): void
{
    $db = polaczenie_bazy();
    if (ttd_kol_poklad()) {
        // Kapitan wchodzi na pokład dopiero w porcie, w którym czeka — bez przenoszenia statku (ttd_kapitanowie_zaokretuj).
        if ($stary === $sid) return;
        $teraz = czas_teraz();
        ttd_kapitan_zejscie($osoba, $teraz);
        if ($sid === '') return;
        $q = $db->prepare('SELECT osoba_id FROM ttd_kapitanowie WHERE firma_id = ? AND statek_id = ? AND zwolniony = 0 AND osoba_id <> ?');
        $q->execute([$fid, $sid, $osoba]);
        foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $inny) ttd_kapitan_zejscie((int) $inny, $teraz);
        $db->prepare('UPDATE ttd_kapitanowie SET statek_id = ?, przydzielono_s = ?, na_pokladzie_od_s = NULL WHERE osoba_id = ?')->execute([$sid, $teraz, $osoba]);
        ttd_kapitan_pamiec_wyczysc();
        ttd_kapitanowie_zaokretuj($teraz);
        return;
    }
    if ($sid !== '') $db->prepare('UPDATE ttd_kapitanowie SET statek_id = NULL WHERE firma_id = ? AND statek_id = ? AND osoba_id <> ?')->execute([$fid, $sid, $osoba]);
    $db->prepare('UPDATE ttd_kapitanowie SET statek_id = ? WHERE osoba_id = ?')->execute([$sid === '' ? null : $sid, $osoba]);
    ttd_kapitan_pamiec_wyczysc();
    foreach (array_unique(array_filter([$stary, $sid])) as $s) ttd_przelicz_trase_statku($fid, $s);
}

function obsluz_ttd_kapitanowie(string $akcja, bool $post): void
{
    if (!in_array($akcja, ['ttd_kapitanowie', 'ttd_kapitan_zatrudnij', 'ttd_kapitan_przydziel', 'ttd_kapitan_zwolnij'], true)) return;
    $u = wymagaj_logowania();
    if (!ttd_kapitanowie_dostepni()) blad('Brak aktualizacji SQL: kapitanowie (SQL/011).');
    $w = $post ? wejscie() : $_GET;
    $fid = (string) ($w['firma_id'] ?? '');
    $firma = ttd_moje_firmy($u)[$fid] ?? null;
    if (!$firma) blad('Nie zarządzasz tą firmą.', 403);
    $siedziba = (string) ($firma['dane']['ttd']['siedziba'] ?? '');
    $db = polaczenie_bazy();
    if ($akcja !== 'ttd_kapitanowie' && ttd_najety((string) ($w['statek_id'] ?? ''))) blad('Ten statek prowadzi jego właściciel.');
    // Port: ze wskazanym statkiem — planeta, na której statek stoi (w locie: do której leci), bez statku — siedziba firmy.
    $portStatku = (string) ($w['statek_id'] ?? '');
    if ($portStatku !== '' && !ttd_statek_firmy($firma, $portStatku)) blad('Tego statku nie ma we flocie firmy.', 404);
    $miejsce = $portStatku !== '' ? ttd_port_statku($fid, $portStatku, czas_teraz()) : $siedziba;
    switch ($akcja) {
        case 'ttd_kapitanowie':
            $port = $miejsce !== '' ? ttd_planeta($miejsce, $u) : null;
            odpowiedz(['port' => $port['nazwa'] ?? null, 'teraz' => czas_teraz(),
                'w_porcie' => $port ? array_map('ttd_kapitan_publiczny', ttd_kapitanowie_w_porcie($port, czas_teraz())) : [],
                'zatrudnieni' => ttd_kapitanowie_firmy($fid)]);

        case 'ttd_kapitan_zatrudnij':
            if (!$post) blad('Zła metoda.', 405);
            if ($portStatku !== '') {
                ttd_rozlicz(); // statek po zaległych kursach może stać już w innym porcie
                $miejsce = ttd_port_statku($fid, $portStatku, czas_teraz());
            }
            if ($miejsce === '') blad($portStatku !== '' ? 'Statek nie ma wpisanej planety postoju.' : 'Firma nie ma siedziby — kapitanów zatrudnia się w jej porcie.');
            $port = ttd_planeta($miejsce, $u);
            $klucz = (string) ($w['klucz'] ?? '');
            $k = null;
            foreach (ttd_kapitanowie_w_porcie($port, czas_teraz()) as $x) if ($x['klucz'] === $klucz) $k = $x;
            if (!$k) blad('Tego kapitana nie ma już w porcie — odleciał albo zatrudnił go ktoś inny.', 404);
            $nazwy = bank_wlasciciele();
            $rachunek = 'f:' . $fid;
            $wynik = bank_zmien(fn(&$bank) => bank_obciaz($bank, $rachunek, (int) $k['zaliczka_kr'], $k['imie'], 'Zaliczka dla kapitana (10 dni pensji)', $nazwy, ['tryb' => 'zakup', 'rodzaj' => 'inwestycja']));
            if ($wynik !== 'ok') blad('Na rachunku firmy brakuje na zaliczkę: ' . number_format($k['zaliczka_kr'], 0, ',', ' ') . ' kr.');
            $wlasna = !$db->inTransaction();
            try {
                if ($wlasna) $db->beginTransaction();
                $db->prepare("INSERT INTO podmioty (typ, nazwa) VALUES ('osoba', ?)")->execute([$k['imie']]);
                $osoba = (int) $db->lastInsertId();
                $db->prepare('INSERT INTO osoby (podmiot_id, rola) VALUES (?, ?)')->execute([$osoba, 'Kapitan transportowca']);
                $qs = $db->prepare('INSERT INTO osoby_statystyki (osoba_id, cecha, wartosc) VALUES (?, ?, ?)');
                foreach ($k['ukryte'] as $cecha => $v) $qs->execute([$osoba, $cecha, $v]);
                eote_npc_zapisz($osoba, $k['karta']);
                $db->prepare('INSERT INTO ttd_kapitanowie (klucz, osoba_id, firma_id, statek_id, pensja_kr_doba, planeta, zatrudniono_s) VALUES (?,?,?,NULL,?,?,?)')
                    ->execute([$k['klucz'], $osoba, $fid, $k['pensja_kr_doba'], $port['nazwa'], czas_teraz()]);
                if ($wlasna) $db->commit();
            } catch (Throwable $e) {
                if ($wlasna && $db->inTransaction()) $db->rollBack();
                bank_zmien(fn(&$bank) => bank_uznaj($bank, $rachunek, (int) $k['zaliczka_kr'], $k['imie'], 'Zwrot zaliczki: zatrudnienie nieudane', $nazwy, ['rodzaj' => 'zwrot']));
                if ($e instanceof PDOException && str_contains($e->getMessage(), 'Duplicate')) blad('Tego kapitana właśnie zatrudnił ktoś inny.');
                throw $e;
            }
            if ($portStatku !== '') ttd_kapitan_na_statek($fid, $osoba, $portStatku, '');
            odpowiedz(['ok' => true, 'osoba_id' => $osoba, 'zatrudnieni' => ttd_kapitanowie_firmy($fid)]);

        case 'ttd_kapitan_przydziel':
            if (!$post) blad('Zła metoda.', 405);
            $osoba = (int) ($w['osoba_id'] ?? 0);
            $sid = (string) ($w['statek_id'] ?? '');
            $q = $db->prepare('SELECT statek_id FROM ttd_kapitanowie WHERE osoba_id = ? AND firma_id = ? AND zwolniony = 0');
            $q->execute([$osoba, $fid]);
            $stary = $q->fetch(PDO::FETCH_ASSOC);
            if (!$stary) blad('Ten kapitan nie pracuje w twojej firmie.', 404);
            ttd_rozlicz();
            ttd_kapitan_na_statek($fid, $osoba, $sid, (string) $stary['statek_id']);
            odpowiedz(['ok' => true, 'zatrudnieni' => ttd_kapitanowie_firmy($fid)]);

        case 'ttd_kapitan_zwolnij':
            if (!$post) blad('Zła metoda.', 405);
            $osoba = (int) ($w['osoba_id'] ?? 0);
            $q = $db->prepare('SELECT statek_id FROM ttd_kapitanowie WHERE osoba_id = ? AND firma_id = ? AND zwolniony = 0');
            $q->execute([$osoba, $fid]);
            $stary = $q->fetch(PDO::FETCH_ASSOC);
            if (!$stary) blad('Ten kapitan nie pracuje w twojej firmie.', 404);
            ttd_rozlicz();
            if (ttd_kol_poklad()) {
                ttd_kapitan_zejscie($osoba, czas_teraz()); // schodzi w porcie, statek wraca do czasów kapitana z przydziału od nowego cyklu
                $db->prepare('UPDATE ttd_kapitanowie SET zwolniony = 1 WHERE osoba_id = ?')->execute([$osoba]);
                odpowiedz(['ok' => true, 'zatrudnieni' => ttd_kapitanowie_firmy($fid)]);
            }
            $db->prepare('UPDATE ttd_kapitanowie SET zwolniony = 1, statek_id = NULL WHERE osoba_id = ?')->execute([$osoba]);
            ttd_kapitan_pamiec_wyczysc();
            if ($stary['statek_id']) ttd_przelicz_trase_statku($fid, (string) $stary['statek_id']);
            odpowiedz(['ok' => true, 'zatrudnieni' => ttd_kapitanowie_firmy($fid)]);
    }
}
