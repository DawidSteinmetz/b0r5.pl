<?php
// FIRMY NPC: spółki giełdy CDEX jako firmy w grze.
//
// • firmy_npc_uzgodnij() — każda notowana spółka dostaje firmę z menedżerem i rachunkiem (dokument „firmy”). Woła ją cron,
//   lista celów wywiadu i lista spółek na mapie, więc nie trzeba już wchodzić jako MG do Katalogu.
// • firma_npc_uzupelnij() — statystyki firmy: siedziba, oddziały, zatrudnienie, przychody, dług, flota, zakłady, magazyn,
//   kontrakty, udziałowcy i poufne sprawy. Liczone z symbolu spółki, branży, kursu i rynku planet, zawsze takie same dla
//   tej samej firmy. Nie są zapisywane: transport i rozliczenia ich nie widzą, czyta je tylko wywiad (api/wywiad.php).
// • firmy_npc_lista() — jawna lista spółek (mapa → Spółki, karta planety).

declare(strict_types=1);

// Branża => [towary transportu, jednostki organizacyjne, typ floty, obrót roczny na jeden kredyt kursu (mln kr)].
const FIRMY_NPC_BRANZE = [
    'stocznie' => [['komponenty_stoczniowe', 'czesci_hipernapedu', 'durastal'], ['Stocznia orbitalna', 'Wydział silników', 'Biuro konstrukcyjne', 'Dok remontowy'], 'ciezki', 9000],
    'napędy' => [['czesci_hipernapedu', 'silniki_jonowe'], ['Fabryka motywatorów', 'Hamownia', 'Laboratorium napędów'], 'sredni', 4000],
    'uzbrojenie' => [['bron_lekka', 'bron_ciezka', 'amunicja'], ['Fabryka broni', 'Poligon', 'Magazyn amunicji', 'Biuro kontraktów wojskowych'], 'sredni', 5000],
    'droidy' => [['droidy', 'moduly_droidow', 'astromechy'], ['Linia montażowa droidów', 'Pracownia mózgów droidów', 'Serwis'], 'sredni', 4200],
    'pojazdy' => [['smigacze', 'czesci_repulsorow', 'skutery_repulsorowe'], ['Fabryka śmigaczy', 'Wydział repulsorów', 'Tor testowy'], 'sredni', 3800],
    'elektronika' => [['elektronika', 'sensory', 'sprzet_domowy'], ['Zakład elektroniki', 'Czysty pokój', 'Laboratorium'], 'sredni', 4000],
    'medycyna' => [['medykamenty', 'bakta', 'kolto'], ['Wytwórnia leków', 'Laboratorium', 'Magazyn chłodniczy'], 'sredni', 4500],
    'górnictwo' => [['metale_rzadkie', 'tibanna', 'bronzium', 'lommit'], ['Kopalnia', 'Zakład wzbogacania', 'Baza sprzętu'], 'ciezki', 5500],
    'przemysł' => [['dobra_konsumpcyjne', 'czesci_maszyn', 'narzedzia_gornicze'], ['Kompleks fabryczny', 'Huta', 'Centrum dystrybucji'], 'ciezki', 7000],
    'energia' => [['ogniwa_paliwowe', 'paliwo', 'chlodziwa'], ['Elektrownia', 'Rafineria', 'Stacja ładowania ogniw'], 'sredni', 3500],
    'żywność' => [['zywnosc', 'zboze', 'owoce', 'wino_korelianskie'], ['Przetwórnia', 'Silosy', 'Chłodnia'], 'ciezki', 4500],
    'tekstylia' => [['tkaniny', 'jedwab', 'skory'], ['Tkalnia', 'Farbiarnia', 'Dom mody'], 'lekki', 2600],
    'media' => [['holonagrania'], ['Studio', 'Węzeł HoloNetu', 'Redakcja'], 'lekki', 2400],
    'transport' => [['dobra_konsumpcyjne', 'elektronika', 'kaf'], ['Terminal przeładunkowy', 'Baza floty', 'Biuro frachtowe'], 'flota', 3600],
    'finanse' => [['aurodium'], ['Skarbiec', 'Biuro kredytów', 'Oddział'], 'lekki', 12000],
];

const FIRMY_NPC_SPRAWY = [
    'Zarząd ukrywa opóźnienia w największym kontrakcie i fałszuje harmonogramy dostaw.',
    'Dwóch dyrektorów wyprowadza zyski przez spółkę zarejestrowaną w Sektorze Korporacyjnym.',
    'Firma płaci Huttom za spokój na jednym ze szlaków i księguje to jako ubezpieczenie.',
    'Imperialne Biuro Bezpieczeństwa ma w zarządzie stałego informatora.',
    'Magazyny są pełniejsze, niż podaje raport roczny: towar czeka na wzrost cen.',
    'Część produkcji znika między zakładem a portem. Nikt nie zgłosił tego władzom.',
    'Trwają ciche rozmowy o przejęciu mniejszego konkurenta.',
    'Załogi jednego z oddziałów planują strajk. Centrala jeszcze o tym nie wie.',
    'Główny konstruktor dostał ofertę od konkurencji i kopiuje dokumentację.',
    'Firma sprzedaje części przez pośredników odbiorcom, o których woli nie pytać.',
    'Bank odmówił przedłużenia linii kredytowej, zarząd szuka pieniędzy poza oficjalnym rynkiem.',
    'Kontrola jakości przepuściła wadliwą partię. Reklamacje są tuszowane.',
];

// Sprawy najważniejszych firm epoki Imperium.
const FIRMY_NPC_SPRAWY_WLASNE = [
    'KDY' => 'Rody Kuatu trzymają pakiet kontrolny i nie dopuszczą do zarządu nikogo z Coruscant.',
    'SFS' => 'Najnowsze zamówienia na myśliwce TIE idą na zamknięte konto Ministerstwa Wojny, bez przetargu.',
    'CEC' => 'Część lekkich frachtowców wychodzi z hal z miejscem na skrytki, którego nie ma w dokumentacji.',
    'INC' => 'Zespół konstruktorów myśliwców pracuje nad projektem, o którym nie wiedzą imperialni audytorzy.',
    'MCS' => 'Stocznie formalnie podlegają imperialnemu zarządowi, ale brygady sabotują przezbrajanie doków.',
    'XTS' => 'Za firmą stoi Czarne Słońce. Część linii przewozi ładunki, których nie ma w manifestach.',
    'ZAL' => 'Zaltin i Xucphra wspólnie ustalają ceny bakty i limity produkcji.',
    'XUC' => 'Imperium gwarantuje firmie połowę monopolu na baktę w zamian za stałe dostawy dla wojska.',
    'SRS' => 'Zarząd SoroSuub przejmuje kolejne kompetencje rządu Sullustu.',
    'IBC' => 'Imperium kontroluje skarbce na Muunilinst, ale część kont sprzed wojny nigdy nie została ujawniona.',
    'CZK' => 'Firma sprzedaje broń obu stronom lokalnych konfliktów przez dwa różne biura handlowe.',
    'MGU' => 'Gildia płaci gubernatorom za koncesje i wysiedlenia na nowych terenach wydobywczych.',
    'TGG' => 'Ród Tagge zabiega o dowództwo floty dla jednego ze swoich.',
    'HNN' => 'Każde wydanie wiadomości zatwierdza cenzor z COMPNOR.',
    'GHS' => 'Gildia tkaczy gromadzi gotówkę na wypadek blokady planety.',
    'CSA' => 'Sektor Korporacyjny płaci Imperium stały udział w zyskach za brak kontroli.',
    'ORT' => 'Firma jest przykrywką Tenloss albo podobnego syndykatu: połowa floty lata bez transponderów.',
];

function firma_npc(array $f): bool
{
    return ($f['spolka_symbol'] ?? '') !== '' && empty($f['czlonkowie']) && !isset($f['dane']['ttd']);
}

function firma_npc_los(string $symbol, string $co, int $n): int
{
    return $n > 0 ? crc32("npc|$symbol|$co") % $n : 0;
}

// Menedżer spółki bez wpisu w firma_npc_domyslny.
function firma_npc_menedzer(string $symbol): array
{
    $imiona = ['Aren', 'Besk', 'Calla', 'Doran', 'Elis', 'Fenra', 'Garven', 'Hesta', 'Ivor', 'Jessa', 'Korin', 'Lyra', 'Madek', 'Nessa', 'Orlan', 'Pella', 'Quin', 'Risha', 'Soren', 'Tessa'];
    $nazwiska = ['Aldren', 'Barrow', 'Cassel', 'Dravos', 'Ekhart', 'Forran', 'Galdis', 'Hestor', 'Indari', 'Jurell', 'Kavan', 'Lorsk', 'Maldris', 'Norvell', 'Ostar', 'Prell', 'Rannoch', 'Sarkin', 'Tolvar', 'Varrik'];
    return [$imiona[firma_npc_los($symbol, 'imie', count($imiona))] . ' ' . $nazwiska[firma_npc_los($symbol, 'nazwisko', count($nazwiska))],
        ['Dyrektor naczelny', 'Prezes zarządu', 'Przewodniczący rady', 'Dyrektor operacyjny'][firma_npc_los($symbol, 'funkcja', 4)]];
}

// Notowane spółki z ostatnim kursem: [symbol => wiersz].
function firmy_npc_instrumenty(): array
{
    static $w = null;
    if ($w !== null) return $w;
    $w = [];
    try {
        $q = polaczenie_bazy()->prepare("SELECT i.symbol, i.nazwa, i.kategoria AS branza, i.pochodzenie, i.cena_bazowa, ge.nazwa AS gielda,
            (SELECT k.kurs FROM kursy_dzienne k WHERE k.instrument_id = i.id AND k.data <= ? ORDER BY k.data DESC LIMIT 1) AS kurs,
            (SELECT k.kurs FROM kursy_dzienne k WHERE k.instrument_id = i.id AND k.data <= ? ORDER BY k.data DESC LIMIT 1) AS kurs_30
            FROM instrumenty i JOIN gielde ge ON ge.id = i.gielda_id WHERE i.rodzaj = 'spolka' AND i.notowany = 1 ORDER BY i.nazwa");
        $q->execute([date('Y-m-d', czas_teraz()), date('Y-m-d', czas_teraz() - 30 * 86400)]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $w[(string) $r['symbol']] = $r;
    } catch (Throwable $e) { /* baza bez giełdy */ }
    return $w;
}

// Brakujące firmy notowanych spółek. Istniejących firm (także graczy o tej samej nazwie) nie zmienia.
function firmy_npc_uzgodnij(): void
{
    $instr = firmy_npc_instrumenty();
    $brak = function (array $firmy) use ($instr): array {
        $b = $instr;
        foreach ($firmy as $f) {
            unset($b[(string) ($f['spolka_symbol'] ?? '')]);
            foreach ($b as $s => $i) if (gielda_klucz_nazwy((string) $i['nazwa']) === gielda_klucz_nazwy((string) ($f['nazwa'] ?? ''))) unset($b[$s]);
        }
        return $b;
    };
    if (!$instr || !$brak(wczytaj('firmy', firmy_puste())['firmy'] ?? [])) return;
    $nowe = [];
    zmien('firmy', function (&$d) use ($brak, &$nowe) {
        foreach ($brak($d['firmy'] ?? []) as $symbol => $i) {
            $symbol = (string) $symbol;
            $spolka = ['symbol' => $symbol, 'nazwa' => (string) $i['nazwa'], 'branza' => (string) $i['branza']];
            $profil = ['transport' => 'transport', 'finanse' => 'finanse', 'górnictwo' => 'wydobycie'][$i['branza']] ?? firma_profil_dla_spolki($spolka);
            $skala = firma_skala_z_wartosci((float) $i['cena_bazowa']);
            [$imie, $funkcja] = firma_npc_domyslny($symbol);
            $f = ['id' => id(), 'nazwa' => $spolka['nazwa'], 'profil' => $profil, 'czlonkowie' => [], 'dane' => firma_dane_puste($profil),
                'spolka_symbol' => $symbol, 'skala' => $skala, 'menedzer_id' => 'npc_' . $symbol];
            $f['dane']['zaloga'][] = ['id' => id(), 'npc_id' => 'npc_' . $symbol, 'imie' => $imie, 'funkcja' => $funkcja, 'pensja' => 0, 'statek' => '', 'budynek' => '',
                'stan' => 'zdrowy', 'statystyki' => ['zarzadzanie' => 5 + firma_npc_los($symbol, 'z', 5), 'logistyka' => 4 + firma_npc_los($symbol, 'l', 5), 'lojalnosc' => 3 + firma_npc_los($symbol, 'lo', 6)],
                'kryptonim' => '', 'gracz' => ''];
            $d['firmy'][] = $f;
            $nowe['f:' . $f['id']] = [$f['nazwa'], firma_kapital_skali($skala)];
        }
        return true;
    }, firmy_puste());
    if (!$nowe) return;
    zmien('bank', function (&$b) use ($nowe) {
        foreach ($nowe as $uid => [$nazwa, $kwota]) {
            if (isset($b['konta'][$uid])) continue;
            bank_konto($b, $uid);
            bank_uznaj($b, $uid, $kwota, 'Kapitał założycielski', 'Rejestracja spółki ' . $nazwa, [$uid => $nazwa]);
        }
    }, bank_pusty());
}

// Planety handlujące towarami branży, od największego obrotu: [towar => [planeta, …]] (tylko jawne).
function firmy_npc_rynek(array $towary): array
{
    static $pamiec = [];
    $w = [];
    foreach ($towary as $t) {
        if (!isset($pamiec[$t])) {
            $pamiec[$t] = [];
            try {
                $q = polaczenie_bazy()->prepare("SELECT planeta FROM gosp_rynek WHERE towar = ? AND obieg = 'oficjalny_hurt' ORDER BY produkcja_t_doba + zuzycie_t_doba DESC, planeta LIMIT 24");
                $q->execute([$t]);
                $pamiec[$t] = array_values(array_filter($q->fetchAll(PDO::FETCH_COLUMN), fn($p) => publ_jawna((string) $p)));
            } catch (Throwable $e) { /* baza bez rynku */ }
        }
        $w[$t] = $pamiec[$t];
    }
    return $w;
}

function firmy_npc_towary(array $kody): array
{
    static $nazwy = null;
    if ($nazwy === null) {
        try { $nazwy = array_column(polaczenie_bazy()->query('SELECT kod, nazwa FROM gosp_towary')->fetchAll(PDO::FETCH_ASSOC), 'nazwa', 'kod'); } catch (Throwable $e) { $nazwy = []; }
    }
    return array_intersect_key($nazwy, array_flip($kody));
}

// Firma NPC ze statystykami: pola danych firmy (budynki, flota, zakłady, magazyn) i $f['npc'].
function firma_npc_uzupelnij(array $f): array
{
    static $pamiec = [];
    if (!firma_npc($f)) return $f;
    $s = (string) $f['spolka_symbol'];
    if (!isset($pamiec[$s])) $pamiec[$s] = firma_npc_statystyki($s, $f);
    $x = $pamiec[$s];
    if (!$x) return $f;
    // To, co MG wpisał firmie ręcznie, ma pierwszeństwo.
    foreach (['budynki', 'flota', 'zaklady', 'magazyn'] as $k) if (empty($f['dane'][$k])) $f['dane'][$k] = $x[$k];
    $f['npc'] = $x['npc'];
    return $f;
}

function firma_npc_statystyki(string $s, array $f): ?array
{
    $i = firmy_npc_instrumenty()[$s] ?? null;
    if (!$i) return null;
    [$towary, $jednostki, $typFloty, $obrotNaKurs] = FIRMY_NPC_BRANZE[(string) $i['branza']] ?? FIRMY_NPC_BRANZE['przemysł'];
    $nazwy = firmy_npc_towary($towary);
    $towary = array_values(array_filter($towary, fn($t) => isset($nazwy[$t])));
    $kurs = (float) ($i['kurs'] ?? $i['cena_bazowa']);
    $baza = (float) $i['cena_bazowa'];
    $l = fn(string $co, int $n) => firma_npc_los($s, $co, $n);

    // Siedziba i oddziały: planety, na których branża firmy naprawdę ma rynek.
    $siedziba = trim((string) $i['pochodzenie']) ?: 'Coruscant';
    $rynek = firmy_npc_rynek($towary);
    $kandydaci = array_values(array_diff(array_unique(array_merge(...array_values($rynek ?: [[]]))), [$siedziba]));
    $ile = min(count($kandydaci), $baza >= 250 ? 6 : ($baza >= 120 ? 4 : ($baza >= 60 ? 3 : 2)));
    usort($kandydaci, fn($a, $b) => $l('o|' . $a, 100000) <=> $l('o|' . $b, 100000));
    $oddzialy = array_slice($kandydaci, 0, $ile);

    $budynki = [['nazwa' => 'Centrala', 'rodzaj' => 'siedziba', 'planeta' => $siedziba]];
    $zaklady = [];
    foreach (array_merge([$siedziba], $oddzialy) as $nr => $p) {
        $typ = $jednostki[($l('j', count($jednostki)) + $nr) % count($jednostki)];
        $budynki[] = ['nazwa' => $typ . ' ' . $p, 'rodzaj' => 'zakład', 'planeta' => $p];
        $zaklady[] = ['nazwa' => $typ . ' ' . $p, 'opis' => 'obciążenie ' . (55 + $l('ob|' . $p, 45)) . '%' . ($towary ? ', ' . $nazwy[$towary[$nr % count($towary)]] : '')];
    }

    // Finanse: obrót ze skali spółki, marża z kondycji, dług.
    $obrot = $baza * $obrotNaKurs * 1e6 * (0.8 + $l('obrot', 41) / 100);
    $marza = 3 + $l('marza', 160) / 10 - ($kurs < $baza * 0.9 ? 4 : 0);
    $akcje = (int) round($obrot * 1.5 / max(1, $baza));
    $zatrudnienie = (int) round($obrot / (90000 + $l('wyd', 120000)));

    // Flota: kilka wymienionych statków, reszta w liczbie.
    $klasy = array_keys(array_filter(ttd_klasy(), fn($k) => $k['od_roku'] <= ttd_rok() && empty($k['wycofany']) && ($typFloty === 'flota' || $k['typ'] === $typFloty)
        && ($k['kategorie'] === null || $typFloty === 'ciezki')));
    $statkow = $typFloty === 'flota' ? (int) round($baza * 1.6) : (int) round($baza / ($typFloty === 'ciezki' ? 5 : 8)) + 2;
    $flota = [];
    $porty = array_merge([$siedziba], $oddzialy);
    // Prawdziwe statki spółki z floty świata (api/ttd_swiat.php); bez niej — szacunek ze skali spółki.
    $swiat = ttd_swiat()['wl'][$s] ?? null;
    if ($swiat) {
        $statkow = count($swiat['statki']);
        foreach ($swiat['statki'] as $n => $x) {
            $k = ttd_klasy()[$x['klasa']];
            $flota[] = ['nazwa' => $s . '-' . (100 + $l('nr' . $n, 900)), 'klasa' => $k['nazwa'], 'ladownosc' => $k['ladownosc_t'], 'stan' => $x['kurs'] ? "w trasie {$x['kurs']['a']} → {$x['kurs']['b']}" : 'w porcie',
                'planeta' => $x['planeta'], 'utrzymanie_kr_doba' => $k['utrzymanie_kr_doba'], 'kapitan_npc' => firma_npc_menedzer($s . '|kap' . $n)[0]];
        }
        $klasy = [];
    }
    for ($n = 0; $n < min($statkow, $baza >= 250 ? 12 : 7) && $klasy; $n++) {
        $kod = $klasy[$l('kl' . $n, count($klasy))];
        $k = ttd_klasy()[$kod];
        [$kapitan] = firma_npc_menedzer($s . '|kap' . $n);
        $flota[] = ['nazwa' => $s . '-' . (100 + $l('nr' . $n, 900)), 'klasa' => $k['nazwa'], 'ladownosc' => $k['ladownosc_t'], 'stan' => $l('st' . $n, 8) ? 'sprawny' : 'w naprawie',
            'planeta' => $porty[$l('pl' . $n, count($porty))], 'utrzymanie_kr_doba' => $k['utrzymanie_kr_doba'], 'kapitan_npc' => $kapitan];
    }

    // Tonaż: drogie towary (płytki rynek, prog_rynku_t) firma wozi w małych ilościach.
    $tony = fn(string $t, int $x) => number_format(max(1, $x * max(1, $baza / 60) * min(1, ttd_prog_rynku($t) / TTD_PROG_RYNKU_T) ** 1.5), 0, ',', ' ') . ' t';
    $magazyn = [];
    foreach ($towary as $t) $magazyn[] = ['nazwa' => $nazwy[$t], 'ilosc' => $tony($t, 200 + $l('m|' . $t, 1800))];
    $kontrakty = [];
    foreach ($oddzialy as $nr => $p) {
        if (!$towary) break;
        $kontrakty[] = [$siedziba, $p, $nazwy[$towary[$nr % count($towary)]], $tony($towary[$nr % count($towary)], 50 + $l('k|' . $p, 950)) . '/tydzień', 'do ' . (2 + $l('kt|' . $p, 22)) . ' mies.'];
    }

    $udz = 21 + $l('u1', 31);
    $imp = 5 + $l('u2', 15);
    $sprawy = isset(FIRMY_NPC_SPRAWY_WLASNE[$s]) ? [FIRMY_NPC_SPRAWY_WLASNE[$s]] : [];
    $od = $l('sprawa', count(FIRMY_NPC_SPRAWY));
    while (count($sprawy) < 2) { $sprawy[] = FIRMY_NPC_SPRAWY[$od % count(FIRMY_NPC_SPRAWY)]; $od += 5; }
    $menedzer = null;
    foreach ($f['dane']['zaloga'] ?? [] as $z) if (!empty($z['npc_id'])) { $menedzer = $z; break; }
    return ['budynki' => $budynki, 'flota' => $flota, 'zaklady' => $zaklady, 'magazyn' => $magazyn, 'npc' => [
        'symbol' => $s, 'branza' => (string) $i['branza'], 'siedziba' => $siedziba, 'kurs' => $kurs, 'kurs_bazowy' => $baza,
        'zatrudnienie' => $zatrudnienie, 'obrot_rok' => $obrot, 'marza_pct' => round($marza, 1), 'zysk_rok' => $obrot * $marza / 100,
        'dlug' => $obrot * (5 + $l('dlug', 60)) / 100, 'akcje' => $akcje, 'kapitalizacja' => $akcje * $kurs, 'statkow' => $statkow,
        'udzialowcy' => [['Rada założycieli', $udz . '%'], ['Skarb Imperium i fundusze państwowe', $imp . '%'], ['Akcje w wolnym obrocie', (100 - $udz - $imp) . '%']],
        'kontrakty' => $kontrakty, 'sprawy' => $sprawy, 'menedzer' => $menedzer]];
}

// Jawna lista spółek dla mapy: bez poufnych statystyk; siedziba tylko na planecie jawnej dla gościa.
function firmy_npc_lista(): array
{
    $w = [];
    foreach (firmy_npc_instrumenty() as $s => $i) {
        $p = trim((string) $i['pochodzenie']);
        $kurs = (float) ($i['kurs'] ?? $i['cena_bazowa']);
        $przed = (float) ($i['kurs_30'] ?? 0);
        $w[] = ['symbol' => (string) $s, 'nazwa' => $i['nazwa'], 'branza' => $i['branza'], 'siedziba' => $p !== '' && publ_jawna($p) ? $p : null, 'gielda' => $i['gielda'],
            'kurs' => $kurs, 'zmiana_30' => $przed > 0 ? round($kurs / $przed - 1, 4) : null,
            'towary' => array_values(firmy_npc_towary(FIRMY_NPC_BRANZE[(string) $i['branza']][0] ?? []))];
    }
    return $w;
}
