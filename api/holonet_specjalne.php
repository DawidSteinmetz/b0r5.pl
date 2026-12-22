<?php
declare(strict_types=1);

// Proklamacja wyznacza początek kalendarza gry.
const HN_PROKLAMACJA = '2010-01-01 00:00:00 UTC';
const HN_START = [
    ['The Clone Wars are over', 'Wojny klonów zakończone',
        'The proclamation of the new Empire marks the end of the Clone Wars. HNN opens its first edition with the restoration of civilian trade in the spotlight.',
        'Proklamacja nowego Imperium zamyka okres wojen klonów. Pierwsze wydanie HNN poświęcamy powrotowi cywilnego handlu.'],
    ['Trade resumes across the systems', 'Handel wraca na szlaki',
        'With the Clone Wars concluded, merchants can once again plan journeys between worlds. The new Imperial authorities declare the principal trade routes open to civilian traffic.',
        'Po zakończeniu wojen klonów kupcy znów mogą planować podróże między światami. Nowe władze Imperium ogłaszają otwarcie głównych szlaków dla ruchu cywilnego.'],
    ['Empire promises security on the routes', 'Imperium obiecuje bezpieczeństwo na trasach',
        'The newly proclaimed Empire guarantees protection for commercial traffic along established routes. Its declaration is intended to reassure merchants returning to interplanetary trade.',
        'Nowo powstałe Imperium gwarantuje ochronę ruchu handlowego na uczęszczanych trasach. Deklaracja ma uspokoić kupców wracających do handlu międzyplanetarnego.'],
    ['Merchants look beyond the war', 'Kupcy patrzą poza okres wojny',
        'The end of the Clone Wars opens a new chapter for merchants planning deliveries. Imperial authorities say safe routes and renewed trade will be central to the postwar economy.',
        'Koniec wojen klonów otwiera nowy rozdział dla kupców planujących dostawy. Władze Imperium zapowiadają, że bezpieczne trasy i wznowiony handel będą podstawą powojennej gospodarki.'],
    ['A new era for the ports', 'Nowa epoka w portach',
        'As the war comes to a close, civilian ports can again look to ordinary commercial traffic. HNN will follow the return of freight between systems under the new Imperial administration.',
        'Wraz z końcem wojny porty cywilne mogą ponownie liczyć na zwykły ruch handlowy. HNN będzie śledzić powrót przewozów między układami pod nową administracją Imperium.'],
    ['Imperial proclamation reaches traders', 'Proklamacja Imperium dociera do kupców',
        'The new Imperial proclamation places the restoration of trade alongside a promise of security. Merchants preparing their first postwar journeys can return to comparing routes and local offers.',
        'Nowa proklamacja Imperium łączy przywrócenie handlu z obietnicą bezpieczeństwa. Kupcy przygotowujący pierwsze powojenne podróże mogą znów porównywać trasy i miejscowe oferty.'],
    ['Freight routes enter a new chapter', 'Szlaki frachtowe otwierają nowy rozdział',
        'With the Clone Wars behind them, freight operators can plan civilian deliveries once more. The Empire states that protecting established transport routes will be a priority.',
        'Po zakończeniu wojen klonów przewoźnicy mogą ponownie planować dostawy cywilne. Imperium deklaruje, że ochrona istniejących tras transportowych będzie jednym z priorytetów.'],
    ['Postwar markets prepare for trade', 'Powojenne rynki czekają na handel',
        'The end of the war gives buyers and suppliers a reason to revisit interrupted trade connections. Imperial officials promise security for the routes linking these markets.',
        'Koniec wojny skłania odbiorców i dostawców do ponownego rozważenia przerwanych kontaktów handlowych. Przedstawiciele Imperium obiecują bezpieczeństwo tras łączących te rynki.'],
    ['Civilian traffic returns to the lanes', 'Ruch cywilny wraca na szlaki',
        'The end of the Clone Wars clears the way for renewed civilian travel and commerce. The Imperial government declares that traders should be able to move freely along established lanes.',
        'Koniec wojen klonów otwiera drogę do wznowienia podróży i handlu cywilnego. Rząd Imperium deklaruje, że kupcy powinni móc swobodnie korzystać z istniejących szlaków.'],
    ['The first postwar trade bulletin', 'Pierwszy powojenny biuletyn handlowy',
        'HNN begins its postwar trade coverage with the proclamation of the Empire. The authorities promise safe passage for commercial traffic as markets reopen to interstellar exchange.',
        'HNN rozpoczyna powojenne relacje handlowe od proklamacji Imperium. Władze obiecują bezpieczny przewóz towarów, gdy rynki ponownie otwierają się na wymianę międzygwiezdną.'],
    ['Suppliers can plan across systems again', 'Dostawcy znów planują przewozy między układami',
        'With the Clone Wars declared over, suppliers can again compare destinations across the trade network. The new Empire pledges to protect the routes used by commercial vessels.',
        'Po ogłoszeniu końca wojen klonów dostawcy mogą znów porównywać cele przewozów w sieci handlowej. Nowe Imperium zobowiązuje się do ochrony tras wykorzystywanych przez statki handlowe.'],
    ['Imperial authorities announce open trade', 'Władze Imperium ogłaszają otwarcie handlu',
        'The Imperial authorities announce the return of free civilian trade after the Clone Wars. Their declaration promises security on the routes, and HNN will follow the reopening of commercial connections.',
        'Władze Imperium ogłaszają powrót swobodnego handlu cywilnego po wojnach klonów. Deklaracja obiecuje bezpieczeństwo na trasach, a HNN będzie śledzić wznowienie połączeń handlowych.'],
];

// Roczny przegląd zamyka dane 1 grudnia o północy czasu świata.
const HN_ROK = [
    'cena_w_gore' => ['The year in rising prices', 'Rok wzrostów cen', 'Our market review gathers reports of price increases recorded since the start of the year.', 'W przeglądzie rynku zebraliśmy doniesienia o wzrostach cen od początku roku.'],
    'cena_w_dol' => ['The year in falling prices', 'Rok spadków cen', 'Our correspondents reviewed the price declines entered in the HNN register this year.', 'Korespondenci przejrzeli spadki cen zapisane w tegorocznym rejestrze HNN.'],
    'akcje_w_gore' => ['Exchange gainers of the year', 'Giełdowi zwycięzcy roku', 'The exchange review looks back at sessions that brought gains for listed companies.', 'Przegląd giełdowy przypomina sesje przynoszące wzrosty notowanych spółek.'],
    'akcje_w_dol' => ['A year of exchange declines', 'Rok giełdowych spadków', 'Our exchange desk has reviewed the declining closes in its annual record.', 'Dział giełdowy przejrzał spadkowe zamknięcia w rocznym rejestrze.'],
    'piraci' => ['Trade routes under threat', 'Szlaki handlowe pod presją piratów', 'The transport desk reviews reports of pirate attacks and the cargo losses recorded in settlements.', 'Dział transportu podsumowuje raporty o napadach piratów i stratach ładunku zapisanych w rozliczeniach.'],
    'imperium' => ['The Imperial order book', 'Imperialna księga zamówień', 'Our contract review brings together the Imperial ship orders recorded in the register this year.', 'Przegląd kontraktów zbiera imperialne zamówienia statków zapisane w tegorocznym rejestrze.'],
    'stocznia_pusta' => ['Idle shipyards in review', 'Przegląd wolnych stoczni', 'We look back at reports of shipyards with no active construction and the capacity available to buyers.', 'Wracamy do doniesień o stoczniach bez aktywnej budowy i miejscach dostępnych dla zamawiających.'],
    'stocznia_pelna' => ['Shipyards at capacity', 'Stocznie przy pełnym obłożeniu', 'The shipbuilding desk reviews the reports of fully occupied construction berths.', 'Dział stoczniowy przegląda doniesienia o pełnym wykorzystaniu stanowisk budowy.'],
    'statek_w_gore' => ['Rising ship prices in review', 'Przegląd wzrostów cen statków', 'Our ship market review gathers the increases recorded in yard price reports.', 'W przeglądzie rynku statków zebraliśmy wzrosty odnotowane w ofertach stoczni.'],
    'statek_w_dol' => ['Ship discounts in review', 'Przegląd przecen statków', 'The annual ship market bulletin revisits the lower quotes recorded at local yards.', 'Roczny biuletyn rynku statków przypomina niższe notowania zapisane w miejscowych stoczniach.'],
    'popyt' => ['Markets seeking supplies', 'Rynki szukające dostaw', 'Our economic review brings together reports where local demand exceeded production.', 'Przegląd gospodarczy zbiera doniesienia z rynków, na których popyt przewyższał miejscową produkcję.'],
    'nadwyzka' => ['Production surpluses of the year', 'Nadwyżki produkcji w mijającym roku', 'Our economic desk reviews reports of production exceeding local demand.', 'Dział gospodarczy podsumowuje doniesienia o produkcji przekraczającej miejscowy popyt.'],
];

function hn_spec_fragmenty(string $tekst, array $d): array
{
    $wynik = [];
    foreach (preg_split('/(\{[a-z_]+\})/', $tekst, -1, PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY) as $f) {
        $x = ['tekst' => $d[$f] ?? $f];
        if ($f === '{p}' && !empty($d['{p}'])) $x += ['rodzaj' => 'planeta', 'klucz' => $d['{p}']];
        if ($f === '{n}' && !empty($d['{towar}'])) $x += ['rodzaj' => 'towar', 'klucz' => $d['{towar}']];
        $wynik[] = $x;
    }
    return $wynik;
}

function hn_spec_tekst(string $tytul, string $tresc, array $d): array
{
    $f = hn_spec_fragmenty($tresc, $d);
    return ['tytul' => strtr($tytul, $d), 'tresc' => strtr($tresc, $d),
        'tytul_fragmenty' => hn_spec_fragmenty($tytul, $d), 'tresc_fragmenty' => $f];
}

function hn_specjalne(PDO $db, int $t): array
{
    $start = [];
    $proklamacja = (int) strtotime(HN_PROKLAMACJA);
    if ($t < $proklamacja) return ['start' => [], 'roczne' => [], 'wyroznij' => false];
    foreach (HN_START as $i => [$en, $pl, $enTekst, $plTekst]) {
        $start[] = ['id' => 'start-' . $i, 'kategoria' => 'specjalne', 'czas_s' => $proklamacja,
            'tekst' => ['basic' => hn_spec_tekst($en, $enTekst, []), 'hune' => hn_spec_tekst($pl, $plTekst, [])]];
    }
    $rok = (int) gmdate('Y', $t);
    $grudzien = (int) gmdate('n', $t) === 12;
    if (!$grudzien) --$rok;
    $roczne = [];
    if ($rok >= 2010) {
        $od = (int) gmmktime(0, 0, 0, 1, 1, $rok);
        $do = (int) gmmktime(0, 0, 0, 12, 1, $rok);
        $q = $db->prepare("SELECT kategoria,dane,ile FROM (
            SELECT kategoria,dane,COUNT(*) OVER (PARTITION BY kategoria) AS ile,
              ROW_NUMBER() OVER (PARTITION BY kategoria ORDER BY
                CAST(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(dane,'$._ocena')),
                  JSON_UNQUOTE(JSON_EXTRACT(dane,'$.pct')),JSON_UNQUOTE(JSON_EXTRACT(dane,'$.v'))) AS DECIMAL(24,6)) DESC,id DESC) AS poz
            FROM redakcja_news WHERE czas_s>=? AND czas_s<?
              AND JSON_EXTRACT(dane,'$._wydanie') IS NULL
            ) x WHERE poz=1");
        $q->execute([$od, $do]);
        $dane = [];
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $dane[$r['kategoria']] = $r;
        foreach (HN_ROK as $kat => [$en, $pl, $enTekst, $plTekst]) {
            $r = $dane[$kat] ?? null;
            $naj = $r ? (json_decode($r['dane'], true) ?: []) : [];
            $ile = (int) ($r['ile'] ?? 0);
            $p = ['{ile}' => (string) $ile, '{p}' => $naj['p'] ?? '', '{n}' => $naj['n'] ?? '',
                '{towar}' => $naj['towar'] ?? '', '{v}' => $naj['v'] ?? '', '{pct}' => $naj['pct'] ?? '',
                '{miara_en}' => ($naj['towar'] ?? '') === 'smigacze' ? 'units per day' : 'tonnes per day',
                '{miara_pl}' => ($naj['towar'] ?? '') === 'smigacze' ? 'szt. na dobę' : 't na dobę'];
            if ($ile) {
                $enTekst .= ' Reports logged before December: {ile}. The leading report concerns ';
                $plTekst .= ' Liczba doniesień zapisanych przed grudniem: {ile}. Najwyżej oceniony raport dotyczy ';
                $temat = !empty($naj['p']) ? '{p}' : '{n}';
                $enTekst .= $temat;
                $plTekst .= $temat;
                if (!empty($naj['p']) && !empty($naj['n'])) {
                    $enTekst .= ' and {n}';
                    $plTekst .= ' oraz {n}';
                }
                $enTekst .= '.';
                $plTekst .= '.';
                if (isset($naj['pct'])) {
                    $enTekst .= ' The recorded change was {pct}%.';
                    $plTekst .= ' Odnotowana zmiana wyniosła {pct}%.';
                } elseif (isset($naj['v'])) {
                    $miary = [
                        'piraci' => [' Recorded cargo loss: {v}%.', ' Odnotowana strata ładunku wyniosła {v}%.'],
                        'imperium' => [' The order covered {v} vessels.', ' Zamówienie obejmowało {v} jednostek.'],
                        'stocznia_pusta' => [' Available berths: {v}.', ' Liczba wolnych stanowisk: {v}.'],
                        'stocznia_pelna' => [' Occupied berths: {v}.', ' Liczba zajętych stanowisk: {v}.'],
                        'popyt' => [' Daily shortfall: {v} {miara_en}.', ' Dobowy niedobór: {v} {miara_pl}.'],
                        'nadwyzka' => [' Daily surplus: {v} {miara_en}.', ' Dobowa nadwyżka: {v} {miara_pl}.'],
                    ];
                    if (isset($miary[$kat])) {
                        $enTekst .= $miary[$kat][0];
                        $plTekst .= $miary[$kat][1];
                    }
                }
            } else {
                $enTekst = 'The available HNN register contains no reports in this category for the period from January to November. We will include recorded developments in future reviews.';
                $plTekst = 'Dostępny rejestr HNN nie zawiera doniesień w tej kategorii za okres od stycznia do listopada. Przyszłe przeglądy uwzględnią zapisane wydarzenia.';
            }
            $roczne[] = ['id' => 'rok-' . $rok . '-' . $kat, 'kategoria' => 'specjalne', 'czas_s' => $do,
                'tekst' => ['basic' => hn_spec_tekst($en, $enTekst, $p), 'hune' => hn_spec_tekst($pl, $plTekst, $p)]];
        }
    }
    return ['start' => $start, 'roczne' => $roczne, 'wyroznij' => $grudzien || $t < $proklamacja + 7 * 86400,
        'domyslne' => $grudzien ? 'roczne' : 'start', 'rok' => $rok - 2010];
}
