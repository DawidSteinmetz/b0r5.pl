<?php
declare(strict_types=1);
require_once __DIR__ . '/jednostki_towarow.php';
require_once __DIR__ . '/holonet_towary.php';
require_once __DIR__ . '/holonet_warianty.php';
require_once __DIR__ . '/holonet_specjalne.php';

// BASIC = angielski, HUNE = polski. Każdy materiał zawiera te same dane w obu wersjach.
const HN_SZABLONY = [
    'cena_w_gore' => [
        ['Price surge on {p}', 'Our correspondents on {p} report a sharp rise in the price of {n}. The latest reading puts it at {v} credits per tonne, up {pct}% from {old}. Buyers should compare local offers before committing to another delivery.'],
        ['Skok cen na {p}', 'Nasi korespondenci z planety {p} donoszą o wyraźnym wzroście ceny towaru „{n}”. Według ostatniego notowania tona kosztuje {v} kr, czyli o {pct}% więcej niż poprzednio, gdy cena wynosiła {old} kr. Kupującym radzimy porównać miejscowe oferty przed kolejną dostawą.']],
    'cena_w_dol' => [
        ['Prices retreat on {p}', 'Market reports from {p} point to a decline in the price of {n}. A tonne now costs {v} credits, compared with {old} previously, a fall of {pct}%. The lower price changes the outlook for merchants planning a delivery to the system.'],
        ['Spadek cen na {p}', 'Z planety {p} otrzymaliśmy doniesienia o spadku ceny towaru „{n}”. Tona kosztuje obecnie {v} kr wobec wcześniejszych {old} kr, co oznacza spadek o {pct}%. Kupcy planujący dostawę do układu powinni uwzględnić nowe notowanie.']],
    'akcje_w_gore' => [
        ['{n} rallies', 'Exchange data show a strong advance in shares of {n}. The latest session closed at {v} credits, a gain of {pct}% over the previous close. Our market desk will follow the next session to see whether the advance holds.'],
        ['Rajd akcji {n}', 'Redakcja giełdowa odnotowała wzrost kursu akcji {n}. Ostatnia sesja zakończyła się kursem {v} kr, o {pct}% wyższym od poprzedniego zamknięcia. Sprawdzimy, czy kolejna sesja przyniesie utrzymanie wzrostu.']],
    'akcje_w_dol' => [
        ['{n} shares slide', 'The latest exchange figures show a setback for {n}. Shares closed at {v} credits, down {pct}% from the previous session. Investors will be watching the next close for signs of a change in direction.'],
        ['Spadek akcji {n}', 'Ostatnie notowania giełdowe przyniosły spadek kursu akcji {n}. Sesja zakończyła się na poziomie {v} kr, o {pct}% niższym od poprzedniego zamknięcia. Kolejne notowania pokażą, czy przecena się utrzyma.']],
    'piraci' => [
        ['Pirate attack reported near {p}', 'Our transport desk has received a report of a pirate attack near {p}. The incident record puts the cargo loss of the commercial transport at {v}%. We will follow developments in the region as further reports arrive.'],
        ['Atak piratów w rejonie {p}', 'Do redakcji dotarł raport o napadzie piratów w rejonie planety {p}. Według rozliczenia transport handlowy stracił {v}% ładunku. Obserwujemy kolejne doniesienia z tego regionu.']],
    'imperium' => [
        ['Imperial ship order on {p}', 'The contract register lists an Imperial order on {p} for a series of {v} vessels of type {n}. Such orders create demand for materials at the construction site. Our economic desk is following the progress of the contract.'],
        ['Imperialne zamówienie na {p}', 'Rejestr kontraktów wskazuje na duże zamówienie Imperium na planecie {p}. Seria obejmuje {v} okrętów typu {n}. Realizacja takiego kontraktu zwiększa zapotrzebowanie na materiały w miejscu budowy. Redakcja gospodarcza będzie śledzić postępy zamówienia.']],
    'stocznia_pusta' => [
        ['Idle shipyard at {p}', 'Our local sources on {p} report that the shipyard currently has no vessels under construction. The register shows {berths} available. Idle capacity can influence local ship availability over time, though prices also depend on the wider fleet market. We are monitoring the next price readings.'],
        ['Pusta stocznia planety {p}', 'Nasi lokalni informatorzy z planety {p} potwierdzają, że stocznia nie prowadzi obecnie żadnej budowy. Do dyspozycji pozostaje {wolne}. Przerwa w produkcji może z czasem wpłynąć na dostępność statków, a ich ceny zależą również od sytuacji na rynku floty. Śledzimy kolejne notowania.']],
    'stocznia_pelna' => [
        ['Shipyard at {p} runs at capacity', 'Our local sources on {p} report that the shipyard is operating at full capacity. The register shows {berths} occupied by construction projects. New orders may have to wait for a berth to become available. We will follow changes in capacity and ship prices.'],
        ['Pełna stocznia planety {p}', 'Z planety {p} otrzymaliśmy informację o pełnym obłożeniu stoczni. Rejestr wskazuje {zajete} zajęte przez budowane statki. Kolejne zamówienia mogą czekać na zwolnienie miejsca. Obserwujemy zmiany obłożenia i ich możliwy wpływ na ceny statków.']],
    'statek_w_gore' => [
        ['Ship prices rise at {p}', 'The shipyard market on {p} has posted a higher price for {n}. The latest quote is {v} credits, an increase of {pct}% from the previous reading. Prospective buyers should check current offers at other yards as well.'],
        ['Drożeje {n}', 'Stoczniowy rynek planety {p} odnotował wzrost ceny jednostki {n}. Aktualna oferta wynosi {v} kr i jest o {pct}% wyższa od poprzedniego notowania. Przed zakupem warto porównać ceny w pozostałych stoczniach.']],
    'statek_w_dol' => [
        ['Ship prices fall at {p}', 'Buyers at the shipyard on {p} are seeing a lower quote for {n}. The price fell by {pct}% to {v} credits since the previous reading. Our desk will monitor whether the discount persists in subsequent offers.'],
        ['Tanieje {n}', 'Kupujący w stoczni na planecie {p} mogą obecnie znaleźć niższą cenę jednostki {n}. Notowanie spadło o {pct}% i wynosi {v} kr. Redakcja sprawdzi, czy niższa cena utrzyma się w kolejnych ofertach.']],
    'popyt' => [
        ['Demand outstrips production on {p}', 'Economic figures from {p} show that local demand for {n} exceeds production by {v} tonnes per day. The gap indicates how much the local market could need from outside sources. Merchants can consult the map to compare producing worlds.'],
        ['Wysoki popyt na towar „{n}”', 'Dane gospodarcze z planety {p} wskazują, że zapotrzebowanie na towar „{n}” przewyższa miejscową produkcję o {v} ton na dobę. Różnicę może pokryć import z innych układów. Na mapie można sprawdzić, które planety mają nadwyżkę tego towaru.']],
    'nadwyzka' => [
        ['Production surplus on {p}', 'Production figures from {p} show a surplus of {n}. Local output exceeds demand by {v} tonnes per day. Traders looking for cargo can compare this market with worlds reporting a shortage.'],
        ['Nadwyżka produkcji na {p}', 'Rejestr gospodarczy planety {p} wykazuje nadwyżkę towaru „{n}”. Produkcja przewyższa lokalne zużycie o {v} ton na dobę. Kupcy mogą porównać ten rynek z planetami, na których odnotowano niedobór.']],
];

// Porównanie ze średnią zapisanych notowań z ostatniego roku.
const HN_ROCZNE = [
    'cena_w_gore' => [['High prices on {p}', 'Correspondents on {p} report a high price for the commodity {n}. A tonne costs {v} credits, {pct}% above the average of recorded quotes over the past year. We are watching local offers for signs of a change.'],
        ['Wysokie ceny na {p}', 'Nasi korespondenci z planety {p} zwracają uwagę na cenę towaru {n}. Tona kosztuje {v} kr, czyli o {pct}% więcej od średniej z notowań zapisanych w ostatnim roku. Obserwujemy miejscowe oferty i sprawdzimy, czy różnica się utrzyma.']],
    'cena_w_dol' => [['Discounts on {p}', 'Reports from {p} put the price of {n} below its recent average. A tonne costs {v} credits, {pct}% less than the average of recorded quotes over the past year. Merchants can compare the offer with prices in other systems.'],
        ['Przeceny na {p}', 'Z planety {p} napływają informacje o niskiej cenie towaru {n}. Tona kosztuje {v} kr, o {pct}% mniej od średniej z notowań zapisanych w ostatnim roku. Kupcy mogą porównać miejscową ofertę z cenami w innych układach.']],
];

// Nagłówki redakcja dobiera raz na podstawie identyfikatora wydania.
const HN_NAGLOWKI = [
    'cena_w_gore' => [
        ['Prices climb on {p}', 'Drogo na {p}'],
        ['Prices rise on {p}', 'Na {p} drożej'],
        ['{p} faces high prices', '{p} i wysokie ceny'],
        ['High prices on {p}', 'Wysokie ceny na {p}'],
        ['Price watch: {p}', 'Analiza cen: {p}'],
        ['Why so expensive on {p}?', 'Czemu tak drogo? Analiza cen: {p}'],
        ['{n} prices rise on {p}', 'Drożeje „{n}” na {p}'],
        ['Market watch on {p}: {n}', 'Rynek „{n}” na {p}'],
    ],
    'cena_w_dol' => [
        ['Prices ease on {p}', 'Na {p} taniej'],
        ['A cheaper market on {p}', 'Niższe ceny na {p}'],
        ['{p} sees prices fall', '{p} i spadek cen'],
        ['Price declines: {p}', 'Analiza spadków: {p}'],
        ['{n} gets cheaper on {p}', 'Tanieje „{n}” na {p}'],
    ],
    'akcje_w_gore' => [
        ['{n} shares rally', 'Rajd akcji {n}'],
        ['Gains for {n}', 'Akcje {n} w górę'],
        ['A strong session for {n}', 'Udana sesja dla {n}'],
    ],
    'akcje_w_dol' => [
        ['{n} shares slide', 'Spadek akcji {n}'],
        ['A weak session for {n}', 'Słaba sesja dla {n}'],
        ['Selling pressure on {n}', 'Akcje {n} pod presją'],
    ],
    'piraci' => [
        ['Pirate attack near {p}', 'Atak piratów w rejonie {p}'],
        ['Transport hit near {p}', 'Napad na transport w rejonie {p}'],
        ['Piracy report: {p}', 'Raport o piratach: {p}'],
    ],
    'imperium' => [
        ['Imperial order on {p}', 'Imperialne zamówienie na {p}'],
        ['Empire commissions ships on {p}', 'Imperium zamawia okręty na {p}'],
        ['Ship contracts: {p}', 'Kontrakty stoczniowe: {p}'],
    ],
    'stocznia_pusta' => [
        ['Idle shipyard at {p}', 'Pusta stocznia planety {p}'],
        ['No builds at {p}', 'Przerwa w budowie na {p}'],
        ['Free berths at {p}', 'Wolne stanowiska na {p}'],
    ],
    'stocznia_pelna' => [
        ['Shipyard at capacity on {p}', 'Pełna stocznia planety {p}'],
        ['All berths occupied at {p}', 'Wszystkie stanowiska zajęte na {p}'],
        ['Heavy workload at {p}', 'Duże obłożenie stoczni na {p}'],
    ],
    'statek_w_gore' => [
        ['Ship prices rise at {p}', 'Statki drożeją na {p}'],
        ['Higher shipyard quotes: {p}', 'Wyższe ceny w stoczni: {p}'],
        ['Ship market watch: {p}', 'Rynek statków: {p}'],
    ],
    'statek_w_dol' => [
        ['Ship prices fall at {p}', 'Statki tanieją na {p}'],
        ['Shipyard discounts at {p}', 'Przeceny w stoczni na {p}'],
        ['Cheaper ships: {p}', 'Tańsze statki: {p}'],
    ],
    'popyt' => [
        ['Supply gap on {p}', 'Niedobór na {p}'],
        ['Demand grows ahead of output on {p}', 'Popyt przewyższa produkcję na {p}'],
        ['Market shortage: {p}', 'Braki na rynku: {p}'],
        ['{n} shortage on {p}', 'Brakuje „{n}” na {p}'],
    ],
    'nadwyzka' => [
        ['Production surplus on {p}', 'Nadwyżka produkcji na {p}'],
        ['More supply than demand on {p}', 'Produkcja przewyższa popyt na {p}'],
        ['Surplus available on {p}', 'Towar w nadmiarze na {p}'],
        ['{n} surplus on {p}', 'Nadwyżka „{n}” na {p}'],
    ],
];

// Starsze materiały porównywały ceny katalogowe.
const HN_KATALOG = [
    'cena_w_gore' => [['High prices on {p}', 'Our correspondents on {p} report a high price for {n}. A tonne costs {v} credits. Our desk will follow local offers for signs of a change.'],
        ['Wysokie ceny na {p}', 'Nasi korespondenci z planety {p} zwracają uwagę na cenę towaru {n}. Tona kosztuje {v} kr. Obserwujemy miejscowe oferty.']],
    'cena_w_dol' => [['Discounts on {p}', 'Reports from {p} point to an attractive offer for {n}. A tonne costs {v} credits. Merchants can compare the offer with prices in other systems.'],
        ['Przeceny na {p}', 'Z planety {p} napływają informacje o niskiej cenie towaru {n}. Tona kosztuje {v} kr. Kupcy mogą porównać miejscową ofertę z cenami w innych układach.']],
    'statek_w_gore' => [['Ship prices at {p}', 'The shipyard at {p} lists {n} at {v} credits. Our desk is comparing offers for this vessel across the shipyards. Buyers can follow the next listings for changes.'],
        ['Ceny statków na planecie {p}', 'W stoczni na planecie {p} jednostka {n} jest oferowana za {v} kr. Redakcja porównuje ceny tej jednostki w pozostałych stoczniach. Obserwujemy kolejne oferty.']],
    'statek_w_dol' => [['Ship discount at {p}', 'A discount on {n} appears in the shipyard listings at {p}. The quoted price is {v} credits. We will watch subsequent offers to see whether the discount remains.'],
        ['Przecena statku na planecie {p}', 'W ofertach stoczni na planecie {p} odnotowaliśmy przecenę jednostki {n}. Cena wynosi {v} kr. Sprawdzimy, czy obniżka utrzyma się w kolejnych ofertach.']],
];

// Pojazdy są sztukami handlowymi. Cena i bilans dotyczą jednej sztuki.
const HN_SMIGACZE = [
    'cena_w_gore' => [['Landspeeder prices rise on {p}', 'Correspondents on {p} report a rise in landspeeder prices. A unit now costs {v} credits, up {pct}% from {old}. We will follow the next local offers.'],
        ['Drożeją śmigacze na {p}', 'Nasi korespondenci z planety {p} donoszą o wzroście cen śmigaczy lądowych i powietrznych. Za jedną sztukę trzeba zapłacić {v} kr, o {pct}% więcej niż poprzednio, gdy cena wynosiła {old} kr. Obserwujemy kolejne oferty sprzedawców.']],
    'cena_w_dol' => [['Landspeeder prices fall on {p}', 'Market reports from {p} point to a decline in landspeeder prices. A unit now costs {v} credits, down {pct}% from {old}. Buyers can compare offers across nearby systems.'],
        ['Tanieją śmigacze na {p}', 'Z planety {p} otrzymaliśmy doniesienia o przecenie śmigaczy lądowych i powietrznych. Cena jednej sztuki spadła z {old} do {v} kr, czyli o {pct}%. Kupujący mogą porównać oferty w sąsiednich układach.']],
    'popyt' => [['Landspeeder shortage on {p}', 'Economic figures from {p} show demand exceeding local landspeeder production by {v} units per day. Imports could help close the gap. The map shows worlds with a production surplus.'],
        ['Brakuje śmigaczy na {p}', 'Dane gospodarcze z planety {p} wskazują, że popyt na śmigacze przewyższa miejscową produkcję o {v} szt. na dobę. Brakujące pojazdy mogą trafić na rynek z innych układów. Na mapie można sprawdzić, gdzie powstają nadwyżki.']],
    'nadwyzka' => [['Landspeeder surplus on {p}', 'Production figures from {p} show a landspeeder surplus of {v} units per day. Local factories produce more vehicles than the market consumes. Traders can compare this supply with worlds reporting shortages.'],
        ['Nadwyżka śmigaczy na {p}', 'Rejestr gospodarczy planety {p} wykazuje nadwyżkę śmigaczy. Miejscowa produkcja przewyższa zużycie o {v} szt. na dobę. Kupcy mogą sprawdzić na mapie, które światy potrzebują dodatkowych pojazdów.']],
];

function hn_stanowiska(int $n): array
{
    $ile = [1 => 'jedno', 2 => 'dwa', 3 => 'trzy', 4 => 'cztery'][$n] ?? (string) $n;
    $rzeczownik = $n === 1 ? 'stanowisko' : (($n % 10 >= 2 && $n % 10 <= 4 && !($n % 100 >= 12 && $n % 100 <= 14)) ? 'stanowiska' : 'stanowisk');
    return ['wolne' => "$ile wolne $rzeczownik", 'zajete' => "$ile $rzeczownik",
        'berths' => "$n " . ($n === 1 ? 'berth' : 'berths')];
}

function hn_miara(string $wartosc, bool $szt, bool $basic): string
{
    $n = (float) str_replace(' ', '', $wartosc);
    if ($basic) return $wartosc . ' ' . ($szt ? ($n == 1 ? 'unit' : 'units') : ($n == 1 ? 'tonne' : 'tonnes'));
    if ($szt) return $wartosc . ' szt.';
    $c = (int) $n;
    $forma = $n == 1 ? 'tona' : ($n != $c || ($c % 10 >= 2 && $c % 10 <= 4 && !($c % 100 >= 12 && $c % 100 <= 14)) ? 'tony' : 'ton');
    return $wartosc . ' ' . $forma;
}

function hn_tekst(string $kat, array $d, ?int $id = null): array
{
    $szablon = !empty($d['roczne']) ? (HN_ROCZNE[$kat] ?? null) : null;
    $szablon ??= ($d['towar'] ?? '') === 'smigacze' && empty($d['katalog']) ? (HN_SMIGACZE[$kat] ?? null) : null;
    if (!empty($d['roczne']) && ($d['towar'] ?? '') === 'smigacze') {
        $szablon = $kat === 'cena_w_gore'
            ? [['High landspeeder prices on {p}', 'Correspondents on {p} report high landspeeder prices. A unit costs {v} credits, {pct}% above the average of recorded quotes over the past year. We are watching the next offers.'],
                ['Wysokie ceny śmigaczy na {p}', 'Nasi korespondenci z planety {p} zwracają uwagę na ceny śmigaczy lądowych i powietrznych. Jedna sztuka kosztuje {v} kr, czyli o {pct}% więcej od średniej z notowań zapisanych w ostatnim roku. Obserwujemy kolejne oferty.']]
            : [['Landspeeder discounts on {p}', 'Reports from {p} point to lower landspeeder prices. A unit costs {v} credits, {pct}% below the average of recorded quotes over the past year. Buyers can compare offers across systems.'],
                ['Przeceny śmigaczy na {p}', 'Z planety {p} napływają informacje o niskich cenach śmigaczy lądowych i powietrznych. Jedna sztuka kosztuje {v} kr, o {pct}% mniej od średniej z notowań zapisanych w ostatnim roku. Kupcy mogą porównać oferty w innych układach.']];
    }
    $szablon ??= !empty($d['katalog']) ? (HN_KATALOG[$kat] ?? null) : null;
    $szablon ??= HN_SZABLONY[$kat] ?? null;
    if (!$szablon) return [];
    $naglowki = HN_NAGLOWKI[$kat] ?? [];
    if (($d['towar'] ?? '') === 'smigacze') {
        if ($kat === 'cena_w_gore') $naglowki = [
            ['Landspeeders cost more on {p}', 'Drożeją śmigacze na {p}'],
            ['Landspeeder prices rise on {p}', 'Na {p} śmigacze są droższe'],
            ['Landspeeder market: {p}', 'Rynek śmigaczy: {p}'],
            ['High landspeeder prices on {p}', 'Czemu śmigacze są tak drogie? Analiza cen: {p}'],
        ];
        if ($kat === 'cena_w_dol') $naglowki = [
            ['Landspeeder discounts on {p}', 'Tańsze śmigacze na {p}'],
            ['Landspeeder prices fall on {p}', 'Na {p} śmigacze tanieją'],
            ['Landspeeder market: {p}', 'Przeceny śmigaczy: {p}'],
        ];
    }
    if ($naglowki) {
        $ziarno = $id ?? crc32($kat . '|' . json_encode($d, JSON_UNESCAPED_UNICODE));
        $naglowek = $naglowki[abs($ziarno) % count($naglowki)];
        foreach ([0, 1] as $i) $szablon[$i][0] = $naglowek[$i];
    }
    $warianty = HN_WARIANTY[$kat] ?? [];
    $nrWariantu = $d['_wariant'] ?? (sprintf('%u', crc32($kat . '|' . ($id ?? json_encode($d)))));
    $wariant = $warianty && empty($d['katalog']) && (!str_starts_with($kat, 'cena_') || isset($d['pct']))
        ? $warianty[(int) ($nrWariantu % count($warianty))] : null;
    if ($wariant && !empty($d['roczne']) && str_starts_with($kat, 'cena_'))
        $wariant = HN_ROCZNE_WARIANTY[(int) ($nrWariantu % count(HN_ROCZNE_WARIANTY))];
    $p = [];
    $stanowiska = hn_stanowiska((int) str_replace(' ', '', (string) ($d['v'] ?? '0')));
    foreach (['n', 'p', 'v', 'old', 'pct'] as $k) $p['{' . $k . '}'] = (string) ($d[$k] ?? '');
    $wzrost = $kat === 'cena_w_gore';
    $porownania = !empty($d['roczne'])
        ? [$wzrost ? '{pct}% above the average of recorded quotes over the past year' : '{pct}% below the average of recorded quotes over the past year',
            $wzrost ? 'o {pct}% więcej od średniej z notowań zapisanych w ostatnim roku' : 'o {pct}% mniej od średniej z notowań zapisanych w ostatnim roku']
        : [$wzrost ? 'up {pct}% from the comparison quote' : 'down {pct}% from the comparison quote',
            $wzrost ? 'o {pct}% więcej od porównywanego notowania' : 'o {pct}% mniej od porównywanego notowania'];
    foreach ($stanowiska as $k => $v) $p['{' . $k . '}'] = $v;
    $towar = in_array($kat, ['cena_w_gore', 'cena_w_dol', 'popyt', 'nadwyzka'], true);
    $fragmenty = function (string $wzor, array $wartosci) use ($d, $towar): array {
        $wynik = [];
        foreach (preg_split('/(\{[a-z]+\})/', $wzor, -1, PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY) as $czesc) {
            $f = ['tekst' => $wartosci[$czesc] ?? $czesc];
            if ($czesc === '{p}' && !empty($d['p'])) $f += ['rodzaj' => 'planeta', 'klucz' => $d['p']];
            if ($czesc === '{n}' && $towar && !empty($d['towar'])) $f += ['rodzaj' => 'towar', 'klucz' => $d['towar']];
            $wynik[] = $f;
        }
        return $wynik;
    };
    $wynik = [];
    foreach (['basic', 'hune'] as $i => $jezyk) {
        $p['{porownanie}'] = strtr($porownania[$i], $p);
        if ($wariant) {
            $tresc = $wariant[$i];
            if (in_array($kat, ['cena_w_gore', 'cena_w_dol'], true)) {
                $szt = ($d['towar'] ?? '') === 'smigacze';
                $tresc = str_replace($i === 0 ? '{v} credits' : '{v} kr',
                    $i === 0 ? ($szt ? '{v} credits per unit' : '{v} credits per tonne') : ($szt ? '{v} kr za sztukę' : '{v} kr za tonę'), $tresc);
            }
            if (in_array($kat, ['popyt', 'nadwyzka'], true)) {
                $tresc = str_replace($i === 0 ? '{v} tonnes' : '{v} ton', '{miara}', $tresc);
                $p['{miara}'] = hn_miara((string) ($d['v'] ?? '0'), ($d['towar'] ?? '') === 'smigacze', $i === 0);
            }
            $szablon[$i][1] = $tresc;
        }
        $temat = $towar ? (HN_TEMATY[$d['towar'] ?? ''] ?? null) : null;
        if ($temat && !$wariant) $szablon[$i][1] .= $i === 0
            ? ' Our market analysis also covers ' . $temat[1] . '.'
            : ' W analizach rynku uwzględniamy także ' . $temat[0] . '.';
        if ($temat && $wariant && (int) $nrWariantu % 3 === 0) $szablon[$i][1] .= $i === 0
            ? ' Our market analysis also covers ' . $temat[1] . '.'
            : ' W analizach rynku uwzględniamy także ' . $temat[0] . '.';
        $podstawienia = array_map(fn($v) => strtr($v, $p), $p);
        $wynik[$jezyk] = ['tytul' => strtr($szablon[$i][0], $podstawienia), 'tresc' => strtr($szablon[$i][1], $podstawienia),
            'tytul_fragmenty' => $fragmenty($szablon[$i][0], $podstawienia), 'tresc_fragmenty' => $fragmenty($szablon[$i][1], $podstawienia)];
    }
    return $wynik;
}

function hn_liczba(float $n): string
{
    return number_format($n, abs($n - round($n)) < .05 ? 0 : 1, '.', ' ');
}

// Wyniki są porównywane wyłącznie wewnątrz kategorii.
function hn_ocena(string $kat, array $d): float
{
    $licz = fn($v) => (float) str_replace([' ', ','], ['', '.'], (string) $v);
    return match ($kat) {
        'cena_w_gore', 'cena_w_dol', 'akcje_w_gore', 'akcje_w_dol', 'statek_w_gore', 'statek_w_dol' => $licz($d['pct'] ?? 0),
        default => $licz($d['v'] ?? 0),
    };
}

// Wydanie zamykamy raz na dobę świata. Starsze niewykorzystane materiały
// uzupełniają spokojne kategorie, z zachowaniem daty zdarzenia.
function hn_publikuj_dzienne(PDO $db, int $t): void
{
    $dzien = intdiv($t, 86400);
    $q = $db->prepare("SELECT czas_s FROM redakcja_probki WHERE klucz='__wydanie_dzienne3'");
    $q->execute();
    $ostatni = $q->fetchColumn();
    if ($ostatni !== false && intdiv((int) $ostatni, 86400) === $dzien) return;
    $od = max(0, ($dzien - 7) * 86400);
    $granica = $dzien * 86400;
    $q = $db->prepare("SELECT id,kategoria,czas_s,dane FROM redakcja_news
        WHERE czas_s>=? AND czas_s<=? AND JSON_EXTRACT(dane,'$._hn3')=1
        AND JSON_EXTRACT(dane,'$._wydanie') IS NULL");
    $q->execute([$od, $t]);
    $kandydaci = $q->fetchAll(PDO::FETCH_ASSOC);
    if (!$kandydaci) return;
    $q = $db->prepare("SELECT dane FROM redakcja_news WHERE czas_s>=?
        AND JSON_EXTRACT(dane,'$._wydanie') IS NOT NULL");
    $q->execute([$od]);
    $uzyte = [];
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $json) {
        $d = json_decode($json, true) ?: [];
        if (isset($d['_zrodlo'])) $uzyte[(int) $d['_zrodlo']] = true;
    }
    // Po uruchomieniu, gdy brak jeszcze zamkniętej doby, dostępne dane
    // pozwalają przygotować pierwsze wydanie od razu.
    $zamkniete = array_filter($kandydaci, fn($r) => (int) $r['czas_s'] < $granica && !isset($uzyte[(int) $r['id']]));
    if ($zamkniete) $kandydaci = $zamkniete;
    elseif ($ostatni !== false) return;
    $grupy = [];
    foreach ($kandydaci as $r) {
        if (isset($uzyte[(int) $r['id']])) continue;
        $d = json_decode($r['dane'], true) ?: [];
        $r['d'] = $d;
        $r['doba'] = intdiv((int) ($d['_zdarzenie_s'] ?? $r['czas_s']), 86400);
        $r['ocena'] = hn_ocena($r['kategoria'], $d);
        $r['temat'] = $d['_temat'] ?? (string) $r['id'];
        $grupy[$r['kategoria']][] = $r;
    }
    $ins = $db->prepare('INSERT IGNORE INTO redakcja_news (odcisk,kategoria,czas_s,dane) VALUES (?,?,?,?)');
    $ile = 0;
    foreach ($grupy as $kat => $lista) {
        usort($lista, fn($a, $b) => ($b['doba'] <=> $a['doba']) ?: ($b['ocena'] <=> $a['ocena']) ?: ((int) $b['id'] <=> (int) $a['id']));
        $tematy = [];
        $przesuniecie = (int) (sprintf('%u', crc32($kat . '|' . $dzien)) % 12);
        foreach ($lista as $r) {
            if (isset($tematy[$r['temat']])) continue;
            $tematy[$r['temat']] = true;
            $d = $r['d'];
            $d['_wydanie'] = $dzien;
            $d['_zrodlo'] = (int) $r['id'];
            $d['_czas_zdarzenia'] = (int) ($d['_zdarzenie_s'] ?? $r['czas_s']);
            $d['_wariant'] = ($przesuniecie + count($tematy) - 1) % 12;
            $ins->execute([hash('sha256', "wydanie3|$dzien|$kat|" . $r['id']), $kat, $t, json_encode($d, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);
            ++$ile;
            if (count($tematy) >= 12) break;
        }
    }
    if ($ile) $db->prepare("INSERT INTO redakcja_probki (klucz,wartosc,czas_s) VALUES ('__wydanie_dzienne3',1,?)
        ON DUPLICATE KEY UPDATE czas_s=VALUES(czas_s)")->execute([$t]);
}

// Wywoływane przez cron po rozliczeniu gospodarki i giełdy. Czas wiadomości jest czasem świata.
function hn_aktualizuj(PDO $db, int $t): void
{
    ttd_wczytaj();
    $lock = 'hn_redakcja_' . (instancja_kod() ?? 'gra');
    $q = $db->prepare('SELECT GET_LOCK(?, 0)'); $q->execute([$lock]);
    if (!(int) $q->fetchColumn()) return;
    try {
        $db->beginTransaction();
        $stan = [];
        foreach ($db->query('SELECT klucz, wartosc, czas_s FROM redakcja_probki')->fetchAll(PDO::FETCH_ASSOC) as $r)
            $stan[$r['klucz']] = [(float) $r['wartosc'], (int) $r['czas_s']];
        $pierwsze = !isset($stan['__wydanie2']);
        // Próbki co godzinę świata, również przy przyspieszonym zegarze.
        if (isset($stan['__krok3']) && $t >= $stan['__krok3'][1] && $t - $stan['__krok3'][1] < 3600) {
            $db->commit(); return;
        }
        $zmiany = [];
        $porownaj = function (string $k, float $v) use (&$stan, &$zmiany, $t): ?float {
            if ($v <= 0 || !is_finite($v)) return null;
            $poprzednia = $stan[$k] ?? null;
            $zmiany[$k] = [$v, $t];
            return $poprzednia && $poprzednia[0] > 0 && $t > $poprzednia[1] ? $poprzednia[0] : null;
        };
        $dzien = intdiv($t, 86400);
        $porownaj_dzien = function (string $k, float $v, ?float $poprzednia) use (&$stan, &$zmiany, $t, $dzien) {
            $k = 'd3:' . $k;
            if ($v <= 0) return null;
            if (isset($stan[$k]) && intdiv($stan[$k][1], 86400) === $dzien) return $stan[$k][0];
            $baza = $poprzednia ?? $v;
            $zmiany[$k] = [$baza, $t];
            $stan[$k] = [$baza, $t];
            return $baza;
        };
        $ins = $db->prepare("INSERT INTO redakcja_news (odcisk,kategoria,czas_s,dane) VALUES (?,?,?,?)
            ON DUPLICATE KEY UPDATE dane=IF(
              CAST(JSON_UNQUOTE(JSON_EXTRACT(VALUES(dane),'$._ocena')) AS DECIMAL(24,6)) >
              CAST(JSON_UNQUOTE(JSON_EXTRACT(dane,'$._ocena')) AS DECIMAL(24,6)), VALUES(dane), dane)");
        $wydaj = function (string $kat, string $zdarzenie, array $d, ?int $kiedy = null) use ($ins, $t) {
            $d['_hn3'] = 1;
            $d['_ocena'] = hn_ocena($kat, $d);
            $d['_zdarzenie_s'] = $kiedy ?? $t;
            $d['_temat'] = in_array($kat, ['piraci','imperium'], true) ? $zdarzenie
                : implode('|', [(string) ($d['p'] ?? ''), (string) ($d['towar'] ?? $d['n'] ?? '')]);
            $ins->execute([hash('sha256', 'kandydat3|' . $kat . '|' . $zdarzenie), $kat, $kiedy ?? $t,
                json_encode($d, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);
        };
        // Jawne, rozpoznawalne ośrodki handlu. Nie publikujemy danych ukrytych planet.
        $planety = ['Coruscant','Tatooine','Naboo','Kuat','Corellia','Alderaan','Kashyyyk','Kamino',
            'Mon Calamari','Mon Cala','Nar Shaddaa','Nal Hutta','Hoth','Mustafar','Bespin','Sullust',
            'Fondor','Eriadu','Lothal','Rendili','Bilbringi','Balmorra','Nubia','Sluis Van','Kessel','Geonosis'];
        $jawne = array_values(array_filter($planety, fn($p) => publ_jawna($p)));
        $roczne = [];
        $archiwum = archiwum_dostepne();   // bez tabel migracji 112 redakcja pisze bez porównań rocznych
        if ($archiwum && (!isset($stan['__roczne']) || intdiv($stan['__roczne'][1], 86400) !== $dzien)) {
            $q = $db->prepare("SELECT klucz,AVG(cena) AS srednia FROM archiwum_cen
                WHERE rodzaj='rynek' AND czas_s BETWEEN ? AND ? GROUP BY klucz HAVING COUNT(*)>=2");
            $q->execute([$t - 368 * 86400, $t]);
            foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $roczne[$r['klucz']] = (float) $r['srednia'];
            $zmiany['__roczne'] = [1, $t];
        }
        if ($jawne) {
            $bilanse = ['popyt' => [], 'nadwyzka' => []];
            $zn = implode(',', array_fill(0, count($jawne), '?'));
            $q = $db->prepare("SELECT r.planeta,r.towar," . ($archiwum ? 'COALESCE(a.probka_cena,r.cena_kr_t) AS cena_kr_t' : 'r.cena_kr_t') . ",r.produkcja_t_doba,r.zuzycie_t_doba,
                    COALESCE(t.nazwa,r.towar) AS nazwa
                FROM gosp_rynek r LEFT JOIN gosp_towary t ON t.kod=r.towar
                " . ($archiwum ? "LEFT JOIN archiwum_cen_stan a ON a.rodzaj='rynek' AND a.klucz=CONCAT(r.planeta,'|',r.towar)" : '') . "
                WHERE r.obieg='oficjalny_hurt' AND r.planeta IN ($zn)");
            $q->execute($jawne);
            foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
                $k = $r['planeta'] . '|' . $r['towar'];
                $v = (float) $r['cena_kr_t']; $pk = 'c:' . hash('sha256', $k);
                $old = $porownaj_dzien($pk, $v, $porownaj($pk, $v));
                $d = ['n' => $r['nazwa'], 'towar' => $r['towar'], 'p' => $r['planeta'], 'v' => hn_liczba($v)];
                if ($old !== null && abs($v / $old - 1) >= .005) {
                    $wydaj($v > $old ? 'cena_w_gore' : 'cena_w_dol', $k . '|' . $dzien, $d +
                        ['old' => hn_liczba($old), 'pct' => hn_liczba(abs($v / $old - 1) * 100)]);
                }
                elseif ($v > 0 && ($srednia = $roczne[$k] ?? 0) > 0) {
                    $roznica = $v / $srednia - 1;
                    if (abs($roznica) >= .25) $wydaj($roznica > 0 ? 'cena_w_gore' : 'cena_w_dol', 'rok|' . $k . '|' . $dzien,
                        $d + ['roczne' => true, 'pct' => hn_liczba(abs($roznica) * 100)]);
                }
                $prod = (float) $r['produkcja_t_doba']; $zuz = (float) $r['zuzycie_t_doba'];
                if (abs($prod - $zuz) >= 1) {
                    $kat = $zuz > $prod ? 'popyt' : 'nadwyzka';
                    $bilanse[$kat][] = [$k, abs($prod - $zuz), $r];
                }
            }
            foreach ($bilanse as $kat => $lista) {
                usort($lista, fn($a, $b) => $b[1] <=> $a[1]);
                foreach (array_slice($lista, 0, 36) as [$k, $roznica, $r])
                    $wydaj($kat, $k . '|' . $dzien, ['n' => $r['nazwa'], 'towar' => $r['towar'],
                        'p' => $r['planeta'], 'v' => hn_liczba($roznica)]);
            }
        }
        // Dwie ostatnie rzeczywiste sesje, bez prognoz.
        $akcje = $db->query("SELECT i.symbol,i.nazwa,a.kurs AS nowy,b.kurs AS stary,a.data
            FROM instrumenty i JOIN kursy_dzienne a ON a.instrument_id=i.id
              AND a.data=(SELECT MAX(x.data) FROM kursy_dzienne x WHERE x.instrument_id=i.id)
            JOIN kursy_dzienne b ON b.instrument_id=i.id
              AND b.data=(SELECT MAX(y.data) FROM kursy_dzienne y WHERE y.instrument_id=i.id AND y.data<a.data)
            WHERE i.rodzaj='spolka' AND i.notowany=1 AND b.kurs>0")->fetchAll(PDO::FETCH_ASSOC);
        foreach ($akcje as $r) {
            $v = (float) $r['nowy']; $old = (float) $r['stary']; $zm = $v / $old - 1;
            if (abs($zm) >= .005) $wydaj($zm > 0 ? 'akcje_w_gore' : 'akcje_w_dol', $r['symbol'] . '|' . $r['data'],
                ['n' => $r['nazwa'], 'v' => hn_liczba($v), 'pct' => hn_liczba(abs($zm) * 100)]);
        }
        $q = $db->prepare("SELECT id,planeta,strata_pct,przybycie_s FROM ttd_napady
            WHERE rozliczono=1 AND strata_pct>0 AND (?=1 OR przybycie_s BETWEEN ? AND ?)
            ORDER BY strata_pct DESC,przybycie_s DESC LIMIT 200");
        $q->execute([(int) $pierwsze, $t - 86400, $t]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) if (publ_jawna($r['planeta']))
            $wydaj('piraci', (string) $r['id'], ['p' => $r['planeta'], 'v' => hn_liczba((float) $r['strata_pct'])], (int) $r['przybycie_s']);
        $q = $db->prepare("SELECT id,typ,planeta,seria,od_s FROM gosp_kontrakty
            WHERE seria>=1 AND ((?=1 AND status='otwarty') OR od_s BETWEEN ? AND ?)
            ORDER BY seria DESC,od_s DESC LIMIT 200");
        $q->execute([(int) $pierwsze, $t - 86400, $t]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) if (publ_jawna($r['planeta']))
            $wydaj('imperium', (string) $r['id'], ['p' => $r['planeta'], 'n' => $r['typ'], 'v' => (int) $r['seria']], (int) $r['od_s']);

        ttd_wczytaj();
        $swiat = ttd_swiat();
        if ($swiat) {
            foreach (TTD_POCHYLNIE as $st => $miejsca) {
                if (!publ_jawna($st) || !isset($swiat['st'][$st])) continue;
                $zajete = count($swiat['st'][$st]['budowa'] ?? []);
                if ($zajete === 0 || $zajete >= $miejsca) {
                    $kat = $zajete === 0 ? 'stocznia_pusta' : 'stocznia_pelna';
                    $wydaj($kat, $st . '|' . intdiv($t, 86400), ['p' => $st, 'v' => $miejsca]);
                }
                // Cena konkretnej klasy w konkretnej stoczni według tej samej funkcji co zakup.
                foreach (ttd_klasy() as $kod => $klasa) {
                    if (!isset($klasa['stocznie'][$st])) continue;
                    $v = ttd_cena_rynkowa($kod, $st, $swiat);
                    if (!$v) continue;
                    $pk = 's:' . hash('sha256', $st . '|' . $kod);
                    $old = $porownaj_dzien($pk, (float) $v, $porownaj($pk, (float) $v));
                    if ($old !== null && abs($v / $old - 1) >= .005)
                        $wydaj($v > $old ? 'statek_w_gore' : 'statek_w_dol', $st . '|' . $kod . '|' . $dzien,
                            ['p' => $st, 'n' => $klasa['nazwa'], 'v' => hn_liczba($v), 'pct' => hn_liczba(abs($v / $old - 1) * 100)]);
                }
            }
        }
        hn_publikuj_dzienne($db, $t);
        $zmiany['__krok'] = [1, $t];
        $zmiany['__krok3'] = [1, $t];
        $zmiany['__wydanie2'] = [1, $t];
        foreach (array_chunk($zmiany, 300, true) as $porcja) {
            $sql = 'INSERT INTO redakcja_probki (klucz,wartosc,czas_s) VALUES ' . implode(',', array_fill(0, count($porcja), '(?,?,?)'))
                . ' ON DUPLICATE KEY UPDATE wartosc=VALUES(wartosc),czas_s=VALUES(czas_s)';
            $args = []; foreach ($porcja as $k => [$v, $s]) array_push($args, $k, $v, $s);
            $db->prepare($sql)->execute($args);
        }
        $db->commit();
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        throw $e;
    } finally {
        $q = $db->prepare('SELECT RELEASE_LOCK(?)'); $q->execute([$lock]);
    }
}

function hn_wydanie(PDO $db): array
{
    // Pierwszy odczyt uruchamia wydanie także wtedy, gdy cron nie zdążył jeszcze pracować.
    if (!$db->query("SELECT 1 FROM redakcja_probki WHERE klucz='__wydanie_dzienne3'")->fetchColumn()) {
        hn_aktualizuj($db, czas_teraz());
    }
    $q = $db->query("SELECT czas_s FROM redakcja_probki WHERE klucz='__wydanie_dzienne3'");
    $czasWydania = $q->fetchColumn();
    if ($czasWydania !== false) {
        $q = $db->prepare("SELECT id,kategoria,czas_s,dane FROM redakcja_news
            WHERE JSON_UNQUOTE(JSON_EXTRACT(dane,'$._wydanie'))=?
            ORDER BY CAST(JSON_UNQUOTE(JSON_EXTRACT(dane,'$._ocena')) AS DECIMAL(24,6)) DESC,id DESC");
        $q->execute([(string) intdiv((int) $czasWydania, 86400)]);
        $r = $q->fetchAll(PDO::FETCH_ASSOC);
    } else {
        $r = [];
    }
    // Starsze wydania przechowują nazwę towaru bez kodu.
    $kody = [];
    foreach ($db->query('SELECT kod,nazwa FROM gosp_towary')->fetchAll(PDO::FETCH_ASSOC) as $towar)
        $kody[$towar['nazwa']] = $towar['kod'];
    $out = [];
    foreach ($r as $x) {
        $dane = json_decode($x['dane'], true) ?: [];
        if (empty($dane['towar']) && isset($dane['n'])) $dane['towar'] = $kody[$dane['n']] ?? null;
        $tekst = hn_tekst($x['kategoria'], $dane, (int) $x['id']);
        if ($tekst) $out[] = ['id' => (int) $x['id'], 'kategoria' => $x['kategoria'], 'czas_s' => (int) $x['czas_s'],
            'czas_zdarzenia_s' => (int) ($dane['_czas_zdarzenia'] ?? $x['czas_s']),
            'tekst' => $tekst, 'nazwa' => $dane['n'] ?? null];
    }
    return ['kategorie' => array_keys(HN_SZABLONY), 'news' => $out, 'specjalne' => hn_specjalne($db, czas_teraz())];
}
