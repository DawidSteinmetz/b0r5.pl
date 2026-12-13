<?php
// Kreator postaci dla nowych graczy (kreator/index.html, narzedzia/kreator/OPIS.md). Działa w każdym świecie, bez własnych tabel.
//
//   GET  api/?a=kreator_stan                          czy gracz może tworzyć postać, skąd jest obecna karta i jej wygląd
//   POST api/?a=kreator_zapisz {karta, wyglad}        zatwierdzenie postaci: karta EotE konta i awatar
//   POST api/?a=mg_stroj_ustaw {id, stroj, ma}        (MG) daje albo odbiera graczowi strój premium
//   POST api/?a=mg_kreator_otworz {id, otwarty}       (MG) oddaje istniejącą kartę do kreatora albo cofa tę zgodę
//
// Postać to zwykła karta EotE konta (eote_cv_*, ta sama, którą MG widzi w generatorze) z dwoma dodatkowymi polami:
//   awatar:  { plec, glowa, gora, dol, caly, skora } — nazwy ze spisu assets/postacie/spis.js
//   kreator: { zapisano, otwarty } — jest tylko w karcie, która przeszła przez kreator albo którą MG do niego oddał
// Konto bez karty to nowy gracz: może stworzyć postać raz. Karta od MG zostaje kartą od MG, bez awatara, dopóki MG jej nie odda.
// Liczby są te same co w js/rdzen/eote.js. Przeglądarce nie wierzymy: rangi, koszty i limity liczymy tu od nowa.

declare(strict_types=1);

const KREATOR_CECHY = ['krzepa', 'zwinnosc', 'intelekt', 'spryt', 'wola', 'prezencja'];
// cechy w kolejności KREATOR_CECHY; pd: na start; stala: umiejętność z rangą od gatunku; wybor: jedna z tych; dowolne: rangi spoza zawodu; talent: darmowy.
const KREATOR_GATUNKI = [
    'czlowiek' => ['cechy' => [2, 2, 2, 2, 2, 2], 'pd' => 110, 'stala' => '', 'wybor' => [], 'dowolne' => 2, 'talent' => ''],
    'bith' => ['cechy' => [1, 2, 2, 2, 2, 2], 'pd' => 110, 'stala' => '', 'wybor' => [], 'dowolne' => 0, 'talent' => ''],
    'bothanin' => ['cechy' => [1, 2, 2, 3, 2, 2], 'pd' => 100, 'stala' => 'ulica', 'wybor' => [], 'dowolne' => 0, 'talent' => 'Przekonujący'],
    'rodianin' => ['cechy' => [2, 3, 2, 2, 1, 2], 'pd' => 100, 'stala' => 'przetrwanie', 'wybor' => [], 'dowolne' => 0, 'talent' => 'Tropiciel'],
    'trandoshanin' => ['cechy' => [3, 1, 2, 2, 2, 2], 'pd' => 90, 'stala' => 'percepcja', 'wybor' => [], 'dowolne' => 0, 'talent' => ''],
    'twilek' => ['cechy' => [1, 2, 2, 2, 2, 3], 'pd' => 100, 'stala' => '', 'wybor' => ['urok', 'oszustwo'], 'dowolne' => 0, 'talent' => ''],
];
const KREATOR_UMIEJETNOSCI = ['astronawigacja', 'atletyka', 'urok', 'zastraszanie', 'komputery', 'opanowanie', 'koordynacja', 'oszustwo', 'dyscyplina',
    'przywodztwo', 'mechanika', 'medycyna', 'negocjacje', 'percepcja', 'pilotaz_plan', 'pilotaz_kosm', 'odpornosc', 'kretactwo', 'skradanie', 'ulica',
    'przetrwanie', 'czujnosc', 'bijatyka', 'artyleria', 'walka_wrecz', 'bron_lekka', 'bron_ciezka', 'w_jadro', 'w_edukacja', 'w_legendy', 'w_rubieze',
    'w_polswiatek', 'w_ksenologia'];
const KREATOR_KARIERY = [
    'lowca' => [['atletyka', 'bijatyka', 'percepcja', 'pilotaz_plan', 'pilotaz_kosm', 'bron_ciezka', 'ulica', 'czujnosc'], ['zabojca', 'gadzeciarz', 'surwiwalista']],
    'kolonista' => [['urok', 'oszustwo', 'w_jadro', 'w_edukacja', 'w_legendy', 'przywodztwo', 'negocjacje', 'ulica'], ['lekarz', 'polityk', 'uczony']],
    'odkrywca' => [['astronawigacja', 'opanowanie', 'w_legendy', 'w_rubieze', 'w_ksenologia', 'percepcja', 'pilotaz_kosm', 'przetrwanie'], ['obiezyswiat', 'zwiadowca', 'handlarz']],
    'najemnik' => [['atletyka', 'bijatyka', 'dyscyplina', 'walka_wrecz', 'pilotaz_plan', 'bron_lekka', 'odpornosc', 'czujnosc'], ['ochroniarz', 'grabiezca', 'zolnierz']],
    'przemytnik' => [['koordynacja', 'oszustwo', 'w_polswiatek', 'percepcja', 'pilotaz_kosm', 'kretactwo', 'ulica', 'czujnosc'], ['pilot', 'lotr', 'zlodziej']],
    'technik' => [['astronawigacja', 'komputery', 'koordynacja', 'dyscyplina', 'w_rubieze', 'mechanika', 'percepcja', 'pilotaz_plan'], ['mechanik', 'technik_wyjety', 'haker']],
];
const KREATOR_SPECJALIZACJE = [
    'zabojca' => ['walka_wrecz', 'bron_ciezka', 'kretactwo', 'skradanie'], 'gadzeciarz' => ['bijatyka', 'zastraszanie', 'mechanika', 'bron_lekka'],
    'surwiwalista' => ['w_ksenologia', 'percepcja', 'odpornosc', 'przetrwanie'], 'lekarz' => ['opanowanie', 'w_edukacja', 'medycyna', 'odpornosc'],
    'polityk' => ['urok', 'zastraszanie', 'oszustwo', 'w_jadro'], 'uczony' => ['w_rubieze', 'w_polswiatek', 'w_ksenologia', 'percepcja'],
    'obiezyswiat' => ['astronawigacja', 'koordynacja', 'negocjacje', 'ulica'], 'zwiadowca' => ['atletyka', 'medycyna', 'pilotaz_plan', 'przetrwanie'],
    'handlarz' => ['oszustwo', 'w_jadro', 'w_polswiatek', 'negocjacje'], 'ochroniarz' => ['artyleria', 'percepcja', 'pilotaz_plan', 'bron_ciezka'],
    'grabiezca' => ['zastraszanie', 'walka_wrecz', 'odpornosc', 'przetrwanie'], 'zolnierz' => ['dyscyplina', 'artyleria', 'przywodztwo', 'bron_ciezka'],
    'pilot' => ['astronawigacja', 'artyleria', 'pilotaz_plan', 'pilotaz_kosm'], 'lotr' => ['urok', 'opanowanie', 'oszustwo', 'bron_lekka'],
    'zlodziej' => ['komputery', 'kretactwo', 'skradanie', 'czujnosc'], 'mechanik' => ['bijatyka', 'mechanika', 'pilotaz_kosm', 'kretactwo'],
    'technik_wyjety' => ['w_edukacja', 'w_polswiatek', 'mechanika', 'ulica'], 'haker' => ['komputery', 'w_edukacja', 'w_polswiatek', 'skradanie'],
];
const KREATOR_Z_KARIERY = 4;           // darmowe rangi z ośmiu umiejętności kariery
const KREATOR_ZE_SPECJALIZACJI = 2;    // i z czterech umiejętności specjalizacji
const KREATOR_RANGA_MAKS = 2;          // przy tworzeniu postaci; wyższe rangi przychodzą dopiero w grze
const KREATOR_TALENTY = ['Zahartowany', 'Hart', 'Błyskawiczna reakcja', 'Szybkie dobycie', 'Przekonujący', 'Tropiciel', 'Kartograf galaktyki',
    'Człowiek z ulicy', 'Twardy w negocjacjach', 'Solidne naprawy', 'Chirurg', 'Mocne ciosy', 'Drugi oddech', 'Zręczny pilot', 'Łamacz szyfrów',
    'Natchniona przemowa', 'Głos dowodzenia', 'Autorytet'];    // pierwszy rząd, 5 PD każdy
const KREATOR_ZOBOWIAZANIA = ['Uzależnienie', 'Zdrada', 'Szantaż', 'Nagroda za głowę', 'Przestępstwo', 'Dług', 'Służba', 'Rodzina', 'Przysługa', 'Przysięga', 'Obsesja', 'Odpowiedzialność'];
const KREATOR_MOTYWACJE = ['Ambicja' => ['Bogactwo', 'Sława', 'Wolność', 'Wiedza', 'Władza', 'Status'],
    'Sprawa' => ['Wolność od Imperium', 'Ochrona słabych', 'Zemsta', 'Sprawiedliwość', 'Wiara', 'Ład i porządek'],
    'Więź' => ['Rodzina', 'Przyjaciel', 'Ukochana osoba', 'Mentor', 'Załoga', 'Rywal']];

// Karta z kreatora po sprawdzeniu zasad. Zwraca samą część, którą ustala gracz; błąd zasad kończy żądanie wyjaśnieniem.
function kreator_karta($k): array
{
    if (!is_array($k)) blad('Brak karty postaci.');
    $klucz = static fn($v): string => is_string($v) ? $v : '';
    $tab = static fn($v): array => is_array($v) ? $v : [];
    $imie = trim((string) preg_replace('/\s+/u', ' ', $klucz($k['imie'] ?? '')));
    if (!preg_match("/^\p{L}[\p{L}\p{M}' .-]{1,39}$/u", $imie)) blad('Imię i nazwisko: od 2 do 40 liter, bez cyfr i znaków specjalnych.');
    $gatunek = $klucz($k['gatunek'] ?? '');
    $g = KREATOR_GATUNKI[$gatunek] ?? null;
    if (!$g) blad('Tego gatunku nie ma w kreatorze.');
    $kariera = $klucz($k['kariera'] ?? '');
    if (!isset(KREATOR_KARIERY[$kariera])) blad('Nieznana kariera.');
    [$zKariery, $specjalizacje] = KREATOR_KARIERY[$kariera];
    $spec = $klucz($tab($k['specjalizacje'] ?? null)[0] ?? '');
    if (!in_array($spec, $specjalizacje, true)) blad('Ta specjalizacja nie należy do wybranej kariery.');
    $zeSpec = KREATOR_SPECJALIZACJE[$spec];

    $wydane = 0;
    $cechy = [];
    foreach (KREATOR_CECHY as $i => $c) {
        $v = (int) ($tab($k['cechy'] ?? null)[$c] ?? 0);
        if ($v < $g['cechy'][$i] || $v > 5) blad('Cechy: od wartości startowej gatunku do 5.');
        for ($n = $g['cechy'][$i] + 1; $n <= $v; $n++) $wydane += 10 * $n;
        $cechy[$c] = $v;
    }

    $um = [];
    $ile = ['wK' => 0, 'wS' => 0, 'wD' => 0, 'wG' => 0];
    foreach (KREATOR_UMIEJETNOSCI as $n) {
        $z = $tab($tab($k['umiejetnosci'] ?? null)[$n] ?? null);
        $wolno = ['wK' => in_array($n, $zKariery, true), 'wS' => in_array($n, $zeSpec, true), 'wD' => !in_array($n, $zKariery, true) && !in_array($n, $zeSpec, true), 'wG' => in_array($n, $g['wybor'], true)];
        $u = [];
        $ranga = $g['stala'] === $n ? 1 : 0;
        foreach ($wolno as $f => $moze) {
            if (empty($z[$f])) continue;
            if (!$moze) blad('Jedna z umiejętności nie pasuje do kariery, specjalizacji albo gatunku.');
            $u[$f] = true;
            $ile[$f]++;
            $ranga++;
        }
        if ($ranga > KREATOR_RANGA_MAKS) blad('Na start umiejętność może mieć najwyżej rangę ' . KREATOR_RANGA_MAKS . '.');
        if ($ranga) $um[$n] = ['ranga' => $ranga] + $u;
    }
    if ($ile['wK'] !== KREATOR_Z_KARIERY || $ile['wS'] !== KREATOR_ZE_SPECJALIZACJI || $ile['wD'] !== $g['dowolne'] || $ile['wG'] !== ($g['wybor'] ? 1 : 0)) {
        blad('Wybierz wszystkie darmowe rangi umiejętności, ani mniej, ani więcej.');
    }

    $talenty = [];
    if ($g['talent'] !== '') $talenty[$g['talent']] = ['nazwa' => $g['talent'], 'poziom' => 1, 'ranga' => 1, 'gatunku' => true];
    foreach ($tab($k['talenty'] ?? null) as $t) {
        $n = $klucz($tab($t)['nazwa'] ?? '');
        if (isset($talenty[$n])) continue;
        if (!in_array($n, KREATOR_TALENTY, true)) blad('Tego talentu nie można wziąć na start.');
        $talenty[$n] = ['nazwa' => $n, 'poziom' => 1, 'ranga' => 1];
        $wydane += 5;
    }
    if ($wydane > $g['pd']) blad("Wydano {$wydane} PD, a ta postać ma na start {$g['pd']}.");

    $zob = $klucz($tab($k['zobowiazanie'] ?? null)['typ'] ?? '');
    if (!in_array($zob, KREATOR_ZOBOWIAZANIA, true)) blad('Wybierz zobowiązanie.');
    $typ = $klucz($tab($k['motywacja'] ?? null)['typ'] ?? '');
    $szczegol = $klucz($tab($k['motywacja'] ?? null)['szczegol'] ?? '');
    if (!in_array($szczegol, KREATOR_MOTYWACJE[$typ] ?? [], true)) blad('Wybierz motywację.');

    return ['imie' => $imie, 'gatunek' => $gatunek, 'kariera' => $kariera, 'specjalizacje' => [$spec], 'cechy' => $cechy, 'umiejetnosci' => $um,
        'talenty' => array_values($talenty), 'zobowiazanie' => ['typ' => $zob], 'motywacja' => ['typ' => $typ, 'szczegol' => $szczegol]];
}

// Stroje premium: nosi je tylko gracz, któremu je przydzielono. Kod to nazwa z STROJE w js/rdzen/plynne.js, w kreator.js ma cechę premium.
// 'konta': loginy albo imiona postaci z przydziałem od razu. Gdy MG zmieni przydział w panelu (Konta), liczy się już tylko pole `stroje` konta.
const STROJE_PREMIUM = [
    'mundur_bialy' => ['nazwa' => 'Biały mundur', 'konta' => ['ISB-2137']],
    'mundur_bialy_pancerz' => ['nazwa' => 'Biały mundur z pancerzem', 'konta' => ['ISB-2137']],
    'pancerz_zlocony' => ['nazwa' => 'Pancerz złocony', 'konta' => ['Mia']],
    'pancerz_peleryna' => ['nazwa' => 'Pancerz z peleryną', 'konta' => []],
];

// Kody strojów premium, które wolno nosić temu kontu. MG widzi wszystkie.
function stroje_premium_konta(array $u): array
{
    if (($u['rola'] ?? '') === 'mg') return array_keys(STROJE_PREMIUM);
    if (is_string($u['stroje'] ?? null)) return array_values(array_intersect(array_keys(STROJE_PREMIUM), explode(',', $u['stroje'])));
    $ja = [mb_strtolower((string) ($u['login'] ?? '')), mb_strtolower(trim((string) ($u['postac'] ?? '')))];
    return array_keys(array_filter(STROJE_PREMIUM, fn(array $s): bool => (bool) array_intersect(array_map('mb_strtolower', $s['konta']), $ja)));
}

// To samo do panelu MG: [{kod, nazwa, ma}].
function stroje_premium_lista(array $u): array
{
    $moje = stroje_premium_konta($u);
    return array_map(fn(string $k): array => ['kod' => $k, 'nazwa' => STROJE_PREMIUM[$k]['nazwa'], 'ma' => in_array($k, $moje, true)], array_keys(STROJE_PREMIUM));
}

// Null: wolno, tekst: powód odmowy. Sprawdza każdą część ubrania, także zapis z pominięciem kreatora (api/wyprawy.php).
function stroj_premium_odmowa(array $u, array $wyglad): ?string
{
    $moje = stroje_premium_konta($u);
    foreach (['gora', 'dol', 'caly'] as $k) {
        $s = preg_replace('/(_gora|_dol)?(:\d)?$/', '', is_string($wyglad[$k] ?? null) ? $wyglad[$k] : '', 1);
        if (isset(STROJE_PREMIUM[$s]) && !in_array($s, $moje, true)) return 'Strój „' . STROJE_PREMIUM[$s]['nazwa'] . '” jest premium i nie ma przydziału dla Twojego konta. Wybierz inne ubranie.';
    }
    return null;
}

// Wygląd: same nazwy ze spisu plansz. Przeglądarka rysuje tylko to, co zna, więc wystarczy pilnować kształtu.
function kreator_awatar($w): array
{
    $w = is_array($w) ? $w : [];
    $o = ['plec' => ($w['plec'] ?? '') === 'k' ? 'k' : 'm',
        'skora' => is_string($w['skora'] ?? null) && preg_match('/^#[0-9a-f]{6}$/i', $w['skora']) ? $w['skora'] : ''];
    foreach (['glowa', 'gora', 'dol', 'caly'] as $k) {
        $o[$k] = is_string($w[$k] ?? null) && preg_match('/^[a-z0-9_]{1,60}(:\d)?$/', $w[$k]) ? $w[$k] : '';
    }
    if (($o['glowa'] === '' || $o['gora'] === '' || $o['dol'] === '') && $o['caly'] === '') blad('Postać nie ma jeszcze wyglądu.');
    return $o;
}

// Skąd jest postać konta: 'brak' (nowy gracz), 'otwarta' (MG oddał kartę do kreatora), 'kreator' albo 'mg'.
function kreator_zrodlo(?array $karta): string
{
    if ($karta === null) return 'brak';
    if (!empty($karta['kreator']['otwarty'])) return 'otwarta';
    return !empty($karta['kreator']['zapisano']) ? 'kreator' : 'mg';
}

// Karta konta w grze właściwej, gdy wybrany jest inny świat (konta są wspólne, karty osobne). W grze właściwej: null.
function kreator_karta_glowna(string $uid): ?array
{
    if (instancja_kod() === null) return null;
    try {
        $q = polaczenie_kont()->prepare('SELECT w.sciezka, w.typ, w.wartosc FROM eote_cv_wartosci w JOIN eote_cv_karty k ON k.id = w.karta_id WHERE k.legacy_uid = ? ORDER BY CHAR_LENGTH(w.sciezka), w.sciezka');
        $q->execute([$uid]);
        return eote_sql_zbuduj($q->fetchAll(PDO::FETCH_ASSOC));
    } catch (Throwable $e) { return null; }
}

// Jak kreator_zrodlo(), ale w innym świecie bez karty liczy się też gra właściwa: kogo prowadzi tam MG, ten nie tworzy postaci sam.
function kreator_zrodlo_konta(string $uid, ?array $karta): string
{
    $z = kreator_zrodlo($karta);
    return $z === 'brak' && kreator_zrodlo(kreator_karta_glowna($uid)) === 'mg' ? 'mg' : $z;
}

// Oddaje kartę konta do kreatora. Woła to MG, a także wyprawy, gdy po śmierci postaci gracz ma stworzyć nową.
function kreator_otworz(string $uid, bool $otwarty = true): bool
{
    $k = eote_gracz_odczytaj($uid);
    if ($k === null) return false;             // bez karty kreator i tak jest otwarty
    $z = is_array($k['kreator'] ?? null) ? $k['kreator'] : ['zapisano' => ''];
    $z['otwarty'] = $otwarty;
    $k['kreator'] = $z;
    eote_sql_zapisz('legacy_uid', $uid, $k);
    return true;
}

function kreator_zajete_imie(string $imie, string $uid): bool
{
    foreach (uzytkownicy() as $x) {
        if ((string) $x['id'] !== $uid && mb_strtolower(trim((string) ($x['postac'] ?? ''))) === mb_strtolower($imie)) return true;
    }
    return false;
}

function obsluz_kreator(string $akcja, bool $post): void
{
    switch ($akcja) {

        case 'kreator_stan':
            $u = wymagaj_logowania();
            $k = eote_gracz_odczytaj((string) $u['id']);
            $zrodlo = kreator_zrodlo_konta((string) $u['id'], $k);
            $wzor = $k ?? kreator_karta_glowna((string) $u['id']);      // postać z gry właściwej czeka gotowa do zatwierdzenia
            $mg = ($u['rola'] ?? '') === 'mg';
            odpowiedz([
                'konto' => (string) $u['id'],
                'imie' => ($u['postac'] ?? '') === ($u['login'] ?? '') ? '' : (string) ($u['postac'] ?? ''),      // konto założone samemu: imienia jeszcze nie ma
                'zrodlo' => $zrodlo,
                'stroje' => stroje_premium_konta($u),
                'moze' => !$mg && in_array($zrodlo, ['brak', 'otwarta'], true),
                // Imię jest częścią innych zapisów (giełda, śledztwa), więc po pierwszym zatwierdzeniu zmienia je tylko MG.
                'imie_stale' => $wzor !== null || !empty($u['postac_stala']),
                'karta' => $wzor === null ? null : array_intersect_key($wzor, array_flip(['imie', 'gatunek', 'kariera', 'specjalizacje', 'cechy', 'umiejetnosci', 'talenty', 'zobowiazanie', 'motywacja'])),
                'wyglad' => $wzor['awatar'] ?? null,
            ]);

        case 'kreator_zapisz':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (($u['rola'] ?? '') === 'mg') blad('Karty MG powstają w generatorze w panelu MG.', 403);
            $uid = (string) $u['id'];
            $w = wejscie();
            $stara = eote_gracz_odczytaj($uid);
            if (!in_array(kreator_zrodlo_konta($uid, $stara), ['brak', 'otwarta'], true)) blad('Twoja postać jest już zatwierdzona. Zmiany wprowadza MG.', 409);
            $nowa = kreator_karta($w['karta'] ?? null);
            $awatar = kreator_awatar($w['wyglad'] ?? null);
            if (($odmowa = stroj_premium_odmowa($u, $awatar)) !== null) blad($odmowa, 403);
            if ($stara !== null) $nowa['imie'] = (string) ($stara['imie'] ?? '') ?: (string) $u['postac'];
            elseif (!empty($u['postac_stala']) || kreator_karta_glowna($uid) !== null) $nowa['imie'] = (string) $u['postac'];
            elseif (kreator_zajete_imie($nowa['imie'], $uid)) blad('Ktoś już nosi to imię. Wybierz inne.', 409);
            // Reszta karty: jak nowaKarta() w js/rdzen/eote.js. Przy karcie oddanej przez MG broń, sprzęt, kredyty, historia i notatki zostają.
            $podstawa = $stara ?? ['grupa' => 3, 'pd' => ['zdobyte' => 0], 'kredyty' => 500, 'bronie' => [],
                'pancerz' => ['nazwa' => 'Ciężkie ubranie', 'pancerz' => 1, 'obrona' => 0], 'ekwipunek' => '', 'planeta' => '',
                'historia' => ['pochodzenie' => '', 'historia' => '', 'charakter' => '', 'cele' => '', 'kontakty' => ''], 'notatki_mg' => ''];
            $nowa['zobowiazanie'] += (array) ($stara['zobowiazanie'] ?? []) + ['wartosc' => 10, 'opis' => '', 'dodatki' => ['pd' => 0, 'kr' => 0]];
            $nowa['motywacja'] += ['opis' => ''];
            $karta = $nowa + [
                'wersja' => 1, 'tryb' => 'gracz', 'awatar' => $awatar, 'kreator' => ['zapisano' => date('c', czas_teraz()), 'otwarty' => false],
                'pochodne' => ['rany' => null, 'wysilek' => null, 'pancerz' => null, 'obrona_w' => null, 'obrona_d' => null],
                'wyglad' => ['plec' => $awatar['plec'] === 'k' ? 'kobieta' : 'mężczyzna'] + (array) ($stara['wyglad'] ?? []) + ['wiek' => '', 'wzrost' => '', 'opis' => ''],
            ] + $podstawa;
            unset($karta['poziom_kariery']);
            eote_sql_zapisz('legacy_uid', $uid, $karta);
            if ($stara === null && empty($u['postac_stala'])) {      // pierwsza postać nadaje kontu imię, wspólne dla wszystkich światów
                $imie = $nowa['imie'];
                zmien('uzytkownicy', function (&$us) use ($uid, $imie) {
                    foreach ($us as &$x) if ((string) $x['id'] === $uid) {
                        $x['postac'] = $imie;
                        $x['postac_stala'] = true;
                    }
                });
            }
            // Wyprawy (api/wyprawy.php) trzymają własną kopię postaci z ranami i plecakiem. Ich odmowa nie cofa karty.
            $wyprawa = null;
            if (instancja_kod() === null && function_exists('wyprawa_postac_wstaw') && wyprawy_dostepne()) {
                try { $wyprawa = wyprawa_postac_wstaw($u, $karta, $awatar); }
                catch (Throwable $ex) { $wyprawa = 'Wyprawy nie przyjęły jeszcze tej postaci. Daj znać MG.'; }
            }
            odpowiedz(['ok' => true, 'imie' => $nowa['imie'], 'wyprawa' => $wyprawa]);

        case 'mg_stroj_ustaw':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $uid = pole('id', 64);
            $stroj = pole('stroj', 60);
            $ma = !empty(wejscie()['ma']);
            if (!isset(STROJE_PREMIUM[$stroj])) blad('Nie ma takiego stroju premium.');
            $ok = zmien('uzytkownicy', function (&$us) use ($uid, $stroj, $ma) {
                foreach ($us as &$x) if ((string) $x['id'] === $uid && ($x['rola'] ?? '') !== 'mg') {
                    $l = array_diff(stroje_premium_konta($x), [$stroj]);
                    if ($ma) $l[] = $stroj;
                    $x['stroje'] = implode(',', $l);
                    return true;
                }
                return false;
            });
            if (!$ok) blad('Nie ma takiego konta gracza.', 404);
            odpowiedz(['ok' => true]);

        case 'mg_kreator_otworz':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $uid = pole('id', 64);
            if (!in_array($uid, array_column(uzytkownicy(), 'id'), true)) blad('Nie ma takiego gracza.', 404);
            if (!kreator_otworz($uid, !empty(wejscie()['otwarty']))) blad('To konto nie ma jeszcze karty w tym świecie. Kartę od MG oddaj do kreatora w grze właściwej.');
            odpowiedz(['ok' => true]);
    }
}
