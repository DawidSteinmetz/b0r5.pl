<?php
// Kreator postaci dla nowych graczy (kreator/index.html, narzedzia/kreator/OPIS.md). Działa w każdym świecie, bez własnych tabel.
//
//   GET  api/?a=kreator_stan                          czy gracz może tworzyć postać, skąd jest obecna karta i jej wygląd
//   POST api/?a=kreator_zapisz {karta, wyglad}        zatwierdzenie postaci: karta EotE konta i awatar
//   POST api/?a=kreator_przebierz {wyglad}            garderoba: sam awatar zatwierdzonej karty, dla gracza ze strojem premium
//   POST api/?a=mg_stroj_ustaw {id, stroj, ma}        (MG) daje albo odbiera graczowi strój premium
//   POST api/?a=mg_kreator_otworz {id, otwarty, pd?, stopien?, czysc?}   (MG) oddaje kartę do kreatora albo cofa tę zgodę. pd: PD zdobyte,
//                                                     stopien: 0–5 we Flocie (null: poza Flotą), czysc: gracz rozdaje punkty od zera
//
// Postać to zwykła karta EotE konta (eote_cv_*, ta sama, którą MG widzi w generatorze) z dwoma dodatkowymi polami:
//   awatar:  { plec, glowa, gora, dol, caly, skora } — nazwy ze spisu assets/postacie/spis.js
//   kreator: { zapisano, otwarty, otwarto, czysc } — jest tylko w karcie, która przeszła przez kreator albo którą MG do niego oddał
// Konto bez karty to nowy gracz: może stworzyć postać raz. Karta od MG zostaje kartą od MG, bez awatara, dopóki MG jej nie odda.
// Postać doświadczona (PD zdobyte > 0) kupuje w kreatorze także rangi do 5, talenty wszystkich poziomów i dodatkowe specjalizacje.
// Cechy podnosi tylko PD startowe, jak w zasadach EotE. Karierę Floty ma tylko karta, w której już jest, ze stopniem od MG.
// Liczby są te same co w js/rdzen/eote.js. Przeglądarce nie wierzymy: rangi, koszty i limity liczymy tu od nowa.

declare(strict_types=1);
require_once __DIR__ . '/kreator_ubrania.php';

const KREATOR_CECHY = ['krzepa', 'zwinnosc', 'intelekt', 'spryt', 'wola', 'prezencja'];
// cechy w kolejności KREATOR_CECHY; pd: na start; stala: umiejętność z rangą od gatunku; wybor: jedna z tych; dowolne: rangi spoza zawodu; talent: darmowy.
const KREATOR_GATUNKI = [
    'czlowiek' => ['cechy' => [2, 2, 2, 2, 2, 2], 'pd' => 110, 'stala' => '', 'wybor' => [], 'dowolne' => 2, 'talent' => ''],
    'bith' => ['cechy' => [1, 2, 2, 2, 2, 2], 'pd' => 110, 'stala' => '', 'wybor' => [], 'dowolne' => 0, 'talent' => ''],
    'bothanin' => ['cechy' => [1, 2, 2, 3, 2, 2], 'pd' => 100, 'stala' => 'ulica', 'wybor' => [], 'dowolne' => 0, 'talent' => 'Przekonujący'],
    'rodianin' => ['cechy' => [2, 3, 2, 2, 1, 2], 'pd' => 100, 'stala' => 'przetrwanie', 'wybor' => [], 'dowolne' => 0, 'talent' => 'Tropiciel'],
    'trandoshanin' => ['cechy' => [3, 1, 2, 2, 2, 2], 'pd' => 90, 'stala' => 'percepcja', 'wybor' => [], 'dowolne' => 0, 'talent' => ''],
    'twilek' => ['cechy' => [1, 2, 2, 2, 2, 3], 'pd' => 100, 'stala' => '', 'wybor' => ['urok', 'oszustwo'], 'dowolne' => 0, 'talent' => ''],
    'shistavanen' => ['cechy' => [2, 3, 2, 2, 1, 2], 'pd' => 100, 'stala' => 'czujnosc', 'wybor' => [], 'dowolne' => 0, 'talent' => '', 'premium' => true],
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
// Kariera Floty (kadet w js/rdzen/eote.js): podstawa i to, co dokłada każdy stopień, od Kadeta do Kapitana.
const KREATOR_FLOTA = ['przywodztwo', 'dyscyplina', 'opanowanie', 'negocjacje', 'w_jadro', 'w_edukacja', 'astronawigacja', 'czujnosc'];
const KREATOR_FLOTA_STOPNIE = [[[], ['mowca']], [['komputery'], []], [['artyleria'], ['oficer_pokladowy']], [['percepcja'], []], [['zastraszanie'], []], [['w_rubieze'], ['dowodca']]];
const KREATOR_FLOTA_SPECJALIZACJE = [
    'mowca' => ['urok', 'zastraszanie', 'percepcja', 'komputery'], 'oficer_pokladowy' => ['artyleria', 'komputery', 'pilotaz_kosm', 'mechanika'],
    'dowodca' => ['przywodztwo', 'zastraszanie', 'opanowanie', 'w_rubieze'],
];
const KREATOR_RANGA_DOSWIADCZONA = 5;  // umiejętności i talenty postaci z PD zdobytymi w grze
const KREATOR_SPECJALIZACJI_MAKS = 5;
const KREATOR_PD_MAKS = 5000;
const KREATOR_Z_KARIERY = 4;           // darmowe rangi z ośmiu umiejętności kariery
const KREATOR_ZE_SPECJALIZACJI = 2;    // i z czterech umiejętności specjalizacji
const KREATOR_RANGA_MAKS = 2;          // przy tworzeniu postaci; wyższe rangi przychodzą dopiero w grze
const KREATOR_TALENTY = ['Zahartowany', 'Hart', 'Błyskawiczna reakcja', 'Szybkie dobycie', 'Przekonujący', 'Tropiciel', 'Kartograf galaktyki',
    'Człowiek z ulicy', 'Twardy w negocjacjach', 'Solidne naprawy', 'Chirurg', 'Mocne ciosy', 'Drugi oddech', 'Zręczny pilot', 'Łamacz szyfrów',
    'Natchniona przemowa', 'Głos dowodzenia', 'Autorytet'];    // pierwszy rząd, 5 PD każdy
const KREATOR_TALENTY_DALSZE = ['Gadżeciarz z warsztatu' => 2, 'Unik' => 2, 'Z bliska' => 2, 'Kontakty czarnego rynku' => 2, 'Zawsze gotów' => 2, 'Postawa obronna' => 2,
    'Nieugięty' => 2, 'Oficer pokładowy' => 2, 'Dowódca polowy' => 2, 'Przewidujący' => 3, 'Precyzyjny strzał' => 3, 'Zgrana załoga' => 3, 'Wytrzymały' => 4,
    'Zabójcza celność' => 4, 'Mistrz pancerza' => 4, 'Taktyk floty' => 4, 'Mistrz retoryki' => 5];      // poziom; tylko postać doświadczona. „Poświęcenie” wpisuje MG.
const KREATOR_TALENTY_RAZ = ['Szybkie dobycie', 'Natchniona przemowa', 'Zawsze gotów', 'Dowódca polowy', 'Zabójcza celność', 'Mistrz pancerza', 'Taktyk floty', 'Mistrz retoryki'];
const KREATOR_ZOBOWIAZANIA = ['Uzależnienie', 'Zdrada', 'Szantaż', 'Nagroda za głowę', 'Przestępstwo', 'Dług', 'Służba', 'Rodzina', 'Przysługa', 'Przysięga', 'Obsesja', 'Odpowiedzialność'];
const KREATOR_MOTYWACJE = ['Ambicja' => ['Bogactwo', 'Sława', 'Wolność', 'Wiedza', 'Władza', 'Status'],
    'Sprawa' => ['Wolność od Imperium', 'Ochrona słabych', 'Zemsta', 'Sprawiedliwość', 'Wiara', 'Ład i porządek'],
    'Więź' => ['Rodzina', 'Przyjaciel', 'Ukochana osoba', 'Mentor', 'Załoga', 'Rywal']];

function kreator_pd_zdobyte(?array $karta): int
{
    return max(0, (int) ($karta['pd']['zdobyte'] ?? 0));
}

// Stopień we Flocie zapisany w karcie: 0 (Kadet) do 5 (Kapitan), null poza Flotą. Dawne klucze karier jak w KARIERY_ZASTEPCZE (eote.js).
function kreator_stopien(?array $karta): ?int
{
    $dawne = ['kadet' => 0, 'mlodszy_oficer' => 2, 'oficer' => 5][$karta['kariera'] ?? ''] ?? null;
    return $dawne === null ? null : max(0, min(5, (int) ($karta['poziom_kariery'] ?? $dawne)));
}

// Pola świeżej karty, których gracz nie ustala: jak nowaKarta() w js/rdzen/eote.js.
function kreator_podstawa(): array
{
    return ['grupa' => 3, 'pd' => ['zdobyte' => 0], 'kredyty' => ubrania_cennik()['start'], 'bronie' => [],
        'pancerz' => ['nazwa' => 'Ciężkie ubranie', 'pancerz' => 1, 'obrona' => 0], 'ekwipunek' => '', 'planeta' => '',
        'historia' => ['pochodzenie' => '', 'historia' => '', 'charakter' => '', 'cele' => '', 'kontakty' => ''], 'notatki_mg' => ''];
}

// Karta z kreatora po sprawdzeniu zasad. Zwraca samą część, którą ustala gracz; błąd zasad kończy żądanie wyjaśnieniem.
// $stara: karta oddana do kreatora. Z niej (nigdy z przeglądarki) pochodzą PD zdobyte, PD za zobowiązanie i stopień we Flocie.
function kreator_karta($k, ?array $stara = null): array
{
    $zdobyte = kreator_pd_zdobyte($stara);
    $stopien = kreator_stopien($stara);
    if (!is_array($k)) blad('Brak karty postaci.');
    $klucz = static fn($v): string => is_string($v) ? $v : '';
    $tab = static fn($v): array => is_array($v) ? $v : [];
    $imie = trim((string) preg_replace('/\s+/u', ' ', $klucz($k['imie'] ?? '')));
    if (!preg_match("/^\p{L}[\p{L}\p{M}' .-]{1,39}$/u", $imie)) blad('Imię i nazwisko: od 2 do 40 liter, bez cyfr i znaków specjalnych.');
    $gatunek = $klucz($k['gatunek'] ?? '');
    $g = KREATOR_GATUNKI[$gatunek] ?? null;
    if (!$g) blad('Tego gatunku nie ma w kreatorze.');
    $kariera = $klucz($k['kariera'] ?? '');
    $flota = $kariera === 'kadet' && $stopien !== null;
    if (!$flota && !isset(KREATOR_KARIERY[$kariera])) blad('Nieznana kariera.');
    if ($flota) {
        $zKariery = KREATOR_FLOTA;
        $specjalizacje = [];
        foreach (array_slice(KREATOR_FLOTA_STOPNIE, 0, $stopien + 1) as [$u, $s]) {
            $zKariery = array_merge($zKariery, $u);
            $specjalizacje = array_merge($specjalizacje, $s);
        }
    } else [$zKariery, $specjalizacje] = KREATOR_KARIERY[$kariera];
    $wszystkieSpec = KREATOR_SPECJALIZACJE + ($flota ? array_intersect_key(KREATOR_FLOTA_SPECJALIZACJE, array_flip($specjalizacje)) : []);
    $specy = array_values(array_unique(array_filter(array_map($klucz, array_values($tab($k['specjalizacje'] ?? null))))));
    if (!$zdobyte) $specy = array_slice($specy, 0, 1);
    $spec = $specy[0] ?? '';
    if (!in_array($spec, $specjalizacje, true)) blad('Ta specjalizacja nie należy do wybranej kariery.');
    if (count($specy) > KREATOR_SPECJALIZACJI_MAKS) blad('Najwyżej ' . KREATOR_SPECJALIZACJI_MAKS . ' specjalizacji.');
    $wydane = 0;
    $zawodowe = $zKariery;                  // umiejętności zawodu: tańsze rangi
    foreach ($specy as $i => $s) {
        if (!isset($wszystkieSpec[$s])) blad('Nieznana specjalizacja.');
        $zawodowe = array_merge($zawodowe, $wszystkieSpec[$s]);
        if ($i) $wydane += 10 * ($i + 1) + (in_array($s, $specjalizacje, true) ? 0 : 10);
    }
    $zeSpec = $wszystkieSpec[$spec];

    $start = $g['pd'] + max(0, (int) ($stara['zobowiazanie']['dodatki']['pd'] ?? 0));
    $wydaneCechy = 0;
    $cechy = [];
    foreach (KREATOR_CECHY as $i => $c) {
        $v = (int) ($tab($k['cechy'] ?? null)[$c] ?? 0);
        if ($v < $g['cechy'][$i] || $v > 5) blad('Cechy: od wartości startowej gatunku do 5.');
        for ($n = $g['cechy'][$i] + 1; $n <= $v; $n++) $wydaneCechy += 10 * $n;
        $cechy[$c] = $v;
    }
    if ($wydaneCechy > $start) blad("Cechy podnosi tylko {$start} PD startowych, a wydano na nie {$wydaneCechy}.");
    $wydane += $wydaneCechy;

    $um = [];
    $ile = ['wK' => 0, 'wS' => 0, 'wD' => 0, 'wG' => 0];
    foreach (KREATOR_UMIEJETNOSCI as $n) {
        $z = $tab($tab($k['umiejetnosci'] ?? null)[$n] ?? null);
        $wolno = ['wK' => in_array($n, $zKariery, true), 'wS' => in_array($n, $zeSpec, true), 'wD' => !in_array($n, $zawodowe, true), 'wG' => in_array($n, $g['wybor'], true)];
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
        if ($zdobyte) {                     // rangi kupione ponad darmowe
            $cel = max($ranga, (int) ($z['ranga'] ?? 0));
            if ($cel > KREATOR_RANGA_DOSWIADCZONA) blad('Umiejętność może mieć najwyżej rangę ' . KREATOR_RANGA_DOSWIADCZONA . '.');
            while ($ranga < $cel) $wydane += 5 * ++$ranga + (in_array($n, $zawodowe, true) ? 0 : 5);
        }
        if ($ranga) $um[$n] = ['ranga' => $ranga] + $u;
    }
    if ($ile['wK'] !== KREATOR_Z_KARIERY || $ile['wS'] !== KREATOR_ZE_SPECJALIZACJI || $ile['wD'] !== $g['dowolne'] || $ile['wG'] !== ($g['wybor'] ? 1 : 0)) {
        blad('Wybierz wszystkie darmowe rangi umiejętności, ani mniej, ani więcej.');
    }

    $talenty = [];
    if ($g['talent'] !== '') $talenty[$g['talent']] = ['nazwa' => $g['talent'], 'poziom' => 1, 'ranga' => 1, 'gatunku' => true];
    foreach ($tab($k['talenty'] ?? null) as $t) {
        $n = $klucz($tab($t)['nazwa'] ?? '');
        $r = $zdobyte ? max(1, (int) ($t['ranga'] ?? 1)) : 1;
        if ($r > (in_array($n, KREATOR_TALENTY_RAZ, true) ? 1 : KREATOR_RANGA_DOSWIADCZONA)) blad("Za dużo rang talentu {$n}.");
        $zGatunku = !empty($talenty[$n]['gatunku']);
        if (isset($talenty[$n]) && !$zGatunku) continue;
        $poziom = in_array($n, KREATOR_TALENTY, true) ? 1 : ($zdobyte ? (KREATOR_TALENTY_DALSZE[$n] ?? 0) : 0);
        if (!$poziom) blad('Tego talentu nie można wziąć na start.');
        if ($zGatunku && $r <= $talenty[$n]['ranga']) continue;
        $wydane += 5 * $poziom * ($r - ($zGatunku ? 1 : 0));
        $talenty[$n] = ['nazwa' => $n, 'poziom' => $poziom, 'ranga' => $r] + ($zGatunku ? ['gatunku' => true] : []);
    }
    $pula = $start + $zdobyte;
    if ($wydane > $pula) blad("Wydano {$wydane} PD, a ta postać ma {$pula}.");

    $zob = $klucz($tab($k['zobowiazanie'] ?? null)['typ'] ?? '');
    if (!in_array($zob, KREATOR_ZOBOWIAZANIA, true)) blad('Wybierz zobowiązanie.');
    $typ = $klucz($tab($k['motywacja'] ?? null)['typ'] ?? '');
    $szczegol = $klucz($tab($k['motywacja'] ?? null)['szczegol'] ?? '');
    if (!in_array($szczegol, KREATOR_MOTYWACJE[$typ] ?? [], true)) blad('Wybierz motywację.');

    return ['imie' => $imie, 'gatunek' => $gatunek, 'kariera' => $kariera, 'specjalizacje' => $specy, 'cechy' => $cechy, 'umiejetnosci' => $um,
        'talenty' => array_values($talenty), 'zobowiazanie' => ['typ' => $zob], 'motywacja' => ['typ' => $typ, 'szczegol' => $szczegol]] + ($flota ? ['poziom_kariery' => $stopien] : []);
}

// Stroje premium: nosi je tylko gracz, któremu je przydzielono. Kod to nazwa z STROJE w js/rdzen/plynne.js, w kreator.js ma cechę premium.
// 'konta': loginy albo imiona postaci z przydziałem od razu. Gdy MG zmieni przydział w panelu (Konta), liczy się już tylko pole `stroje` konta.
const STROJE_PREMIUM = [
    'elita_dowodca' => ['nazwa' => 'Elita zielona: dowódca', 'konta' => []],
    'elita_liniowy' => ['nazwa' => 'Elita zielona: żołnierz liniowy', 'konta' => []],
    'elita_zwiadowca' => ['nazwa' => 'Elita zielona: zwiadowca', 'konta' => []],
    'elita_ciezki' => ['nazwa' => 'Elita zielona: ciężki', 'konta' => []],
    'mundur_bialy' => ['nazwa' => 'Biały mundur', 'konta' => ['ISB-2137']],
    'mundur_bialy_pancerz' => ['nazwa' => 'Biały mundur z pancerzem', 'konta' => ['ISB-2137']],
    'mundur_moffa' => ['nazwa' => 'Mundur galowy Moffa', 'konta' => []],
    'pancerz_moffa' => ['nazwa' => 'Pancerz taktyczny Moffa', 'konta' => []],
    'mundur_kapitana' => ['nazwa' => 'Mundur galowy kapitana floty', 'konta' => []],
    'pancerz_kapitana' => ['nazwa' => 'Pancerz taktyczny kapitana floty', 'konta' => []],
    'mundur_porucznika' => ['nazwa' => 'Mundur galowy porucznika', 'konta' => []],
    'pancerz_porucznika' => ['nazwa' => 'Pancerz taktyczny porucznika', 'konta' => []],
    'pancerz_zlocony' => ['nazwa' => 'Pancerz złocony', 'konta' => ['Mia']],
    'pancerz_peleryna' => ['nazwa' => 'Pancerz z peleryną', 'konta' => []],
    'shistavanen' => ['nazwa' => 'Gatunek Shistavanen (całe ciało z modelu)', 'konta' => []],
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
        if (isset(STROJE_PREMIUM[$s]) && !in_array($s, $moje, true)) return 'Strój „' . STROJE_PREMIUM[$s]['nazwa'] . '” wydaje się tylko z przydziału. Wybierz inne ubranie.';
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

// Garderoba: gracz ze strojem premium sam zmienia wygląd zatwierdzonej postaci, także tej od MG. Karta musi być w tym świecie,
// a jej gatunek mieć głowy w kreatorze (KREATOR_GATUNKI).
function kreator_garderoba(array $u, ?array $karta): bool
{
    return ($u['rola'] ?? '') !== 'mg' && in_array(kreator_zrodlo($karta), ['kreator', 'mg'], true)
        && isset(KREATOR_GATUNKI[$karta['gatunek'] ?? '']);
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
// $reset (tylko MG): pd: PD zdobyte, stopien: 0–5 we Flocie albo null, czysc: kreator zaczyna od nierozdanych punktów. Bez karty powstaje nowa.
function kreator_otworz(string $uid, bool $otwarty = true, ?array $reset = null, string $imie = ''): bool
{
    $k = eote_gracz_odczytaj($uid);
    if ($k === null && $reset === null) return false;             // bez karty kreator i tak jest otwarty
    $k ??= ['wersja' => 1, 'tryb' => 'gracz', 'imie' => $imie, 'gatunek' => 'czlowiek', 'kariera' => 'przemytnik', 'specjalizacje' => ['pilot'],
        'cechy' => array_fill_keys(KREATOR_CECHY, 2), 'umiejetnosci' => [], 'talenty' => [],
        'zobowiazanie' => ['typ' => 'Dług', 'wartosc' => 10, 'opis' => '', 'dodatki' => ['pd' => 0, 'kr' => 0]],
        'motywacja' => ['typ' => 'Ambicja', 'szczegol' => 'Wolność', 'opis' => ''], 'wyglad' => ['wiek' => '', 'plec' => '', 'wzrost' => '', 'opis' => ''],
        'pochodne' => ['rany' => null, 'wysilek' => null, 'pancerz' => null, 'obrona_w' => null, 'obrona_d' => null]] + kreator_podstawa();
    $z = is_array($k['kreator'] ?? null) ? $k['kreator'] : ['zapisano' => ''];
    $z['otwarty'] = $otwarty;
    if ($otwarty) {
        $z['otwarto'] = date('c', czas_teraz());      // nowy klucz szkicu: dawny szkic z przeglądarki nie wraca
        $z['czysc'] = !empty($reset['czysc']);
    }
    if ($reset !== null) {
        $k['pd'] = ['zdobyte' => $reset['pd']] + (array) ($k['pd'] ?? []);
        if ($reset['stopien'] !== null) {
            if (kreator_stopien($k) === null) $k['specjalizacje'] = ['mowca'];
            $k['kariera'] = 'kadet';
            $k['poziom_kariery'] = $reset['stopien'];
        } elseif (kreator_stopien($k) !== null) {
            $k['kariera'] = 'przemytnik';
            $k['specjalizacje'] = ['pilot'];
            unset($k['poziom_kariery']);
        }
    }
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
                'garderoba' => kreator_garderoba($u, $k),
                'plec' => ['kobieta' => 'k', 'mężczyzna' => 'm'][mb_strtolower(trim((string) ($wzor['wyglad']['plec'] ?? '')))] ?? '',      // karta od MG nie ma awatara
                'moze' => !$mg && in_array($zrodlo, ['brak', 'otwarta'], true),
                // Imię jest częścią innych zapisów (giełda, śledztwa), więc po pierwszym zatwierdzeniu zmienia je tylko MG.
                'imie_stale' => $wzor !== null || !empty($u['postac_stala']),
                'karta' => $wzor === null ? null : array_intersect_key($wzor, array_flip(['imie', 'gatunek', 'kariera', 'specjalizacje', 'cechy', 'umiejetnosci', 'talenty', 'zobowiazanie', 'motywacja', 'pd', 'poziom_kariery'])),
                'czysc' => !empty($k['kreator']['czysc']),
                'otwarto' => $zrodlo === 'otwarta' ? (string) ($k['kreator']['otwarto'] ?? '') : '',
                'wyglad' => $wzor['awatar'] ?? null,
                'portfel' => ubrania_portfel($wzor),
            ]);

        case 'kreator_zapisz':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (($u['rola'] ?? '') === 'mg') blad('Karty MG powstają w generatorze w panelu MG.', 403);
            $uid = (string) $u['id'];
            $w = wejscie();
            $stara = eote_gracz_odczytaj($uid);
            if (!in_array(kreator_zrodlo_konta($uid, $stara), ['brak', 'otwarta'], true)) blad('Twoja postać jest już zatwierdzona. Zmiany wprowadzają kadry.', 409);
            $nowa = kreator_karta($w['karta'] ?? null, $stara);
            $awatar = kreator_awatar($w['wyglad'] ?? null);
            if (($odmowa = stroj_premium_odmowa($u, $awatar)) !== null) blad($odmowa, 403);
            try { $zakup = ubrania_rozlicz($awatar, $stara); }
            catch (DomainException $ex) { blad($ex->getMessage(), 400); }
            if (!empty(KREATOR_GATUNKI[$nowa['gatunek']]['premium']) && !in_array($nowa['gatunek'], stroje_premium_konta($u), true)) blad('Ten gatunek wymaga osobnej zgody. Wybierz inny.', 403);
            if ($stara !== null) $nowa['imie'] = (string) ($stara['imie'] ?? '') ?: (string) $u['postac'];
            elseif (!empty($u['postac_stala']) || kreator_karta_glowna($uid) !== null) $nowa['imie'] = (string) $u['postac'];
            elseif (kreator_zajete_imie($nowa['imie'], $uid)) blad('Ktoś już nosi to imię. Wybierz inne.', 409);
            // Reszta karty: jak nowaKarta() w js/rdzen/eote.js. Przy karcie oddanej przez MG broń, sprzęt, kredyty, historia i notatki zostają.
            $podstawa = $stara ?? kreator_podstawa();
            $nowa['zobowiazanie'] += (array) ($stara['zobowiazanie'] ?? []) + ['wartosc' => 10, 'opis' => '', 'dodatki' => ['pd' => 0, 'kr' => 0]];
            $nowa['motywacja'] += ['opis' => ''];
            $karta = $nowa + [
                'wersja' => 1, 'tryb' => 'gracz', 'awatar' => $awatar, 'kreator' => ['zapisano' => date('c', czas_teraz()), 'otwarty' => false],
                'pochodne' => ['rany' => null, 'wysilek' => null, 'pancerz' => null, 'obrona_w' => null, 'obrona_d' => null],
                'wyglad' => ['plec' => $awatar['plec'] === 'k' ? 'kobieta' : 'mężczyzna'] + (array) ($stara['wyglad'] ?? []) + ['wiek' => '', 'wzrost' => '', 'opis' => ''],
            ] + $podstawa;
            $karta['kredyty'] = $zakup['kredyty'];
            $karta['ubrania'] = $zakup['ubrania'];
            if (!isset($nowa['poziom_kariery'])) unset($karta['poziom_kariery']);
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
            // Sama wystawia się tylko świeża postać. Doświadczoną zabiera MG (wyprawa_zapros w api/wyprawy.php).
            $wyprawa = null;
            if (!kreator_pd_zdobyte($stara) && instancja_kod() === null && function_exists('wyprawa_postac_wstaw') && wyprawy_dostepne()) {
                try { $wyprawa = wyprawa_postac_wstaw($u, $karta, $awatar); }
                catch (Throwable $ex) { $wyprawa = 'Kurier nie przyjął jeszcze tej postaci. Spróbuj ponownie za chwilę.'; }
            }
            odpowiedz(['ok' => true, 'imie' => $nowa['imie'], 'wyprawa' => $wyprawa]);

        case 'kreator_przebierz':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $uid = (string) $u['id'];
            $karta = eote_gracz_odczytaj($uid);
            if (!kreator_garderoba($u, $karta)) blad('Garderoba wymaga zatwierdzonej postaci.', 403);
            $awatar = kreator_awatar(wejscie()['wyglad'] ?? null);
            if (($odmowa = stroj_premium_odmowa($u, $awatar)) !== null) blad($odmowa, 403);
            try { $zakup = ubrania_rozlicz($awatar, $karta); }
            catch (DomainException $ex) { blad($ex->getMessage(), 400); }
            $karta['kredyty'] = $zakup['kredyty'];
            $karta['ubrania'] = $zakup['ubrania'];
            $karta['awatar'] = $awatar;      // reszta karty zostaje, jak była
            eote_sql_zapisz('legacy_uid', $uid, $karta);
            // Kopia postaci na wyprawy: tylko ta sama osoba, bo gracz może tam prowadzić przejętego kompana.
            if (instancja_kod() === null && function_exists('wyprawa_wyglad') && wyprawy_dostepne()) {
                try {
                    polaczenie_bazy()->prepare("UPDATE wyprawy_postacie SET wyglad=? WHERE login=? AND stan='zywa' AND imie=?")
                        ->execute([json_encode(wyprawa_wyglad($awatar)), (string) $u['login'], (string) ($karta['imie'] ?? '')]);
                } catch (Throwable $ex) { /* karta jest już zapisana */ }
            }
            odpowiedz(['ok' => true, 'portfel' => ubrania_portfel($karta)]);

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
            $konto = null;
            foreach (uzytkownicy() as $x) if ((string) $x['id'] === $uid) $konto = $x;
            if ($konto === null || ($konto['rola'] ?? '') === 'mg') blad('Nie ma takiego gracza.', 404);
            $w = wejscie();
            $reset = null;
            if (!empty($w['otwarty']) && array_key_exists('pd', $w)) {
                $pd = filter_var($w['pd'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => KREATOR_PD_MAKS]]);
                if ($pd === false) blad('PD zdobyte: liczba od 0 do ' . KREATOR_PD_MAKS . '.');
                $stopien = $w['stopien'] ?? null;
                if ($stopien !== null && !in_array($stopien, [0, 1, 2, 3, 4, 5], true)) blad('Nie ma takiego stopnia we Flocie.');
                $reset = ['pd' => $pd, 'stopien' => $stopien, 'czysc' => !empty($w['czysc'])];
            }
            if (!kreator_otworz($uid, !empty($w['otwarty']), $reset, (string) ($konto['postac'] ?? ''))) blad('To konto nie ma jeszcze karty w tym świecie. Kartę od MG oddaj do kreatora w grze właściwej.');
            odpowiedz(['ok' => true]);
    }
}
