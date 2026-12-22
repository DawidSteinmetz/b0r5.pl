<?php
// KONTRAKTY IMPERIALNE. Imperium zleca budowę okrętu w stoczni, a firmy graczy wspólnie dowożą materiały do doku.
// Opis: docs/economy2/05_architektura_wdrozenie.md, 36.7. Tabele: migracje 180 i 181 (SQL 102 i 103).
//
// Budowę ISD zleca automat (ktr_krok), gdy zapas durastali obniży cenę w stoczni; MG może zlecać własne i zmieniać każdy kontrakt.
// Za każdego zleconego ISD można zezłomować jednego Venatora: to zleca tylko MG, a złom trafia stopniowo na rynek wybranej planety.
//
// Okręt powstaje etapami (kadłub, pancerz, systemy, rozruch). Każdy etap ma listę towarów i termin; następny rusza, gdy poprzedni
// ma komplet. Trasa w trybie 'kontrakt' (api/ttd.php, ttd_rozlicz) oddaje ładunek do bieżącego etapu, a nadwyżkę sprzedaje na rynku.
// Towar oddany do kontraktu nie trafia na rynek, więc nie zbija ceny: po to kontrakt jest, gdy gracze nasycą planetę.
//
// Zapłata za tonę = cena rynku bez zapasów (idzie za kursem giełdy) + premia liczona w marżach towaru. Część premii (na_koniec)
// czeka na koniec etapu i przepada, gdy etap skończy się po terminie. Kar nie ma.
// W pierwszej połowie terminu jedna firma wypełni najwyżej udzial_max każdej pozycji. Pozycje z lekkie = 1 są tylko dla małych statków.
//
// Akcje:
//   kontrakty          GET  kontrakty na planetach, które widzi gracz: etapy, ceny, dostawy, wykonawcy, ukończone okręty
//   mg_kontrakty       GET  wszystkie kontrakty, nasycone rynki, doki
//   mg_kontrakt_wylicz GET  ?planeta= &dni= : propozycja etapów i ilości z tego, ile gracze teraz wożą
//   mg_kontrakt_towar  GET  ?planeta= &towar= : ceny jednego towaru do kalkulatora
//   mg_kontrakt_nowy   POST {planeta, typ, nazwy, opis, seria, stanowisko_id, premia, na_koniec, udzial_max, etapy: [{nazwa, dni, pozycje: [{towar, ilosc_t, lekkie}]}], powod}
//   mg_kontrakt_zmien  POST {id, nazwy, opis, premia, na_koniec, udzial_max, dni_dodaj, ilosci: {pozycja: t}, zamknij, powod}
//   mg_kontrakt_auto   POST {wlaczone, prog, rownolegle, planety: [..], dni, premia, na_koniec, udzial_max, powod}
//   mg_kontrakt_zlomuj POST {planeta, sztuk, zlom_t, dni, powod} (zlom_t: z jednego Venatora)
//   mg_kontrakt_zlom_stop POST {id, powod}

declare(strict_types=1);

const KTR_LEKKI_T = 250.0;      // największa ładowność statku w puli dla małych frachtowców
const KTR_UDZIAL_FLOTY = 0.6;   // kalkulator: taka część tego, co gracze wożą, ma wystarczyć na kontrakt
const KTR_PLATNIK = 'Skarb Imperium';
const KTR_ISD = 'Gwiezdny Niszczyciel typu Imperial I';   // ISD II jeszcze nie zaprojektowano; MG może zmienić typ w kontrakcie
const KTR_METAL = 'durastal';        // nadwyżka tego towaru uruchamia automat
const KTR_ZLOM = 'zlom_przemyslowy';
const KTR_ZLOM_T = 8000000.0;        // złom z jednego Venatora: rozebrany w 30 dni obniża cenę na typowym złomowisku o ok. marżę
const KTR_PRZERWA_S = 30 * 86400;    // po zamknięciu kontraktu przez MG automat tyle czasu nie zleca na tej planecie
const KTR_NAZWY = ['Vigilant Order', 'Steadfast', 'Iron Decree', 'Resolute Hand', 'Unyielding', 'Sovereign Might', 'Stern Judgment', 'Silent Verdict', 'Black Meridian', 'Core Sentinel',
    'Pale Dominion', 'Triumphant Will', 'Austerity', 'Grave Mandate', 'Long Reach', 'Cold Authority', 'High Edict', 'Paragon of Order', 'Last Argument', 'Obedience'];
const KTR_SZABLON = [
    ['nazwa' => 'Kadłub', 'towary' => ['durastal', 'komponenty_stoczniowe']],
    ['nazwa' => 'Pancerz', 'towary' => ['karwanium', 'meleenium', 'zersium', 'neutronium']],
    ['nazwa' => 'Systemy', 'towary' => ['elektronika', 'czesci_hipernapedu', 'bron_ciezka']],
    ['nazwa' => 'Rozruch', 'towary' => ['paliwo', 'tibanna', 'amunicja']],
];

// ---------- odczyt ----------

// Kontrakty z etapami i pozycjami okrętu budowanego teraz. $blokuj: w transakcji, która je zmieni (dzieci też, żeby odczyt był bieżący).
function ktr_wczytaj(string $gdzie = "status = 'otwarty'", array $par = [], bool $blokuj = false): array
{
    $db = polaczenie_bazy();
    $fu = $blokuj ? ' FOR UPDATE' : '';
    $q = $db->prepare("SELECT * FROM gosp_kontrakty WHERE {$gdzie} ORDER BY id{$fu}");
    $q->execute($par);
    $qe = $db->prepare("SELECT * FROM gosp_kontrakty_etapy WHERE kontrakt_id = ? AND sztuka = ? ORDER BY etap{$fu}");
    $qp = $db->prepare("SELECT * FROM gosp_kontrakty_pozycje WHERE kontrakt_id = ? AND sztuka = ? ORDER BY etap, lekkie DESC, id{$fu}");
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $k = ['id' => (int) $r['id'], 'typ' => (string) $r['typ'], 'nazwy' => (string) $r['nazwy'], 'opis' => (string) $r['opis'], 'planeta_id' => (int) $r['planeta_id'],
            'planeta' => (string) $r['planeta'], 'stanowisko_id' => $r['stanowisko_id'] === null ? null : (int) $r['stanowisko_id'], 'seria' => (int) $r['seria'],
            'sztuka' => (int) $r['sztuka'], 'etap' => (int) $r['etap'], 'premia' => (float) $r['premia'], 'na_koniec' => (float) $r['na_koniec'],
            'udzial_max' => (float) $r['udzial_max'], 'status' => (string) $r['status'], 'postep' => (int) $r['postep'], 'od_s' => (int) $r['od_s'],
            'koniec_s' => $r['koniec_s'] === null ? null : (int) $r['koniec_s'], 'auto' => (string) $r['mg_id'] === '', 'etapy' => [], 'pozycje' => []];
        $qe->execute([$k['id'], $k['sztuka']]);
        foreach ($qe->fetchAll(PDO::FETCH_ASSOC) as $e) {
            $k['etapy'][(int) $e['etap']] = ['nr' => (int) $e['etap'], 'nazwa' => (string) $e['nazwa'], 'dni' => (float) $e['dni'], 'od_s' => $e['od_s'] === null ? null : (int) $e['od_s'],
                'do_s' => $e['do_s'] === null ? null : (int) $e['do_s'], 'koniec_s' => $e['koniec_s'] === null ? null : (int) $e['koniec_s'], 'w_terminie' => $e['w_terminie'] === null ? null : (bool) $e['w_terminie']];
        }
        $qp->execute([$k['id'], $k['sztuka']]);
        foreach ($qp->fetchAll(PDO::FETCH_ASSOC) as $p) {
            $k['pozycje'][(int) $p['id']] = ['id' => (int) $p['id'], 'etap' => (int) $p['etap'], 'towar' => (string) $p['towar'], 'lekkie' => (bool) $p['lekkie'],
                'ilosc_t' => (float) $p['ilosc_t'], 'dost_t' => (float) $p['dostarczono_t'], 'firmy' => [], 'zmiany' => []];
        }
        if ($k['pozycje']) {
            foreach ($db->query('SELECT * FROM gosp_kontrakty_dostawy WHERE pozycja_id IN (' . implode(',', array_keys($k['pozycje'])) . ')' . $fu)->fetchAll(PDO::FETCH_ASSOC) as $d) {
                $k['pozycje'][(int) $d['pozycja_id']]['firmy'][(string) $d['firma_id']] = ['t' => (float) $d['ilosc_t'], 'kr' => (int) $d['wyplacono_kr'], 'czeka' => (int) $d['czeka_kr'], 'ost' => (int) $d['ostatnia_s']];
            }
        }
        $w[$k['id']] = $k;
    }
    return $w;
}

// Nazwa okrętu serii: typ z nazwą własną albo numerem.
function ktr_okret(array $k, int $sztuka): string
{
    $n = trim(explode("\n", $k['nazwy'])[$sztuka - 1] ?? '');
    return $k['typ'] . ($n !== '' ? " „{$n}”" : ($k['seria'] > 1 ? " nr {$sztuka}" : ''));
}

function ktr_tytul(array $k): string
{
    $n = trim(explode("\n", $k['nazwy'])[$k['sztuka'] - 1] ?? '');
    return 'Kontrakt Imperialny ' . ($n !== '' ? "„{$n}”" : ktr_okret($k, $k['sztuka']));
}

// Procent budowy bieżącego okrętu: każdy etap waży tyle samo, w etapie każda pozycja tyle samo.
function ktr_postep(array $k): int
{
    $etapy = max(1, count($k['etapy']));
    $czesci = [];
    foreach ($k['pozycje'] as $p) if ($p['etap'] === $k['etap']) $czesci[] = min(1.0, $p['dost_t'] / max(0.1, $p['ilosc_t']));
    return (int) floor(100 * ($k['etap'] - 1 + ($czesci ? array_sum($czesci) / count($czesci) : 0)) / $etapy + 1e-6);
}

// Czy na planecie jest otwarty kontrakt, w którym ten towar występuje (także w późniejszym etapie).
function ktr_szuka(int $planeta, string $towar): bool
{
    foreach (ktr_wczytaj("status = 'otwarty' AND planeta_id = ?", [$planeta]) as $k) foreach ($k['pozycje'] as $p) if ($p['towar'] === $towar) return true;
    return false;
}

// ---------- zapłata i dostawy ----------

// [zapłata przy rozładunku, premia po etapie] w kr/t. $cB: zwykła cena sprzedaży tego ładunku; kontrakt nigdy nie płaci mniej.
function ktr_stawka(array $k, array $rynek, float $cA, float $cB, array $bon): array
{
    $bez = ttd_cena($rynek, 0.0);
    $bez = max($cB, $bez + $bon['cena'] * max(0.0, $bez - $cA));
    $premia = $k['premia'] * $rynek['marza'];
    return [round($bez + $premia * (1 - $k['na_koniec']), 2), $premia * $k['na_koniec']];
}

// Ile ton pozycja przyjmie teraz od firmy; drugi element: czy zatrzymał ją limit jednej firmy.
function ktr_wolne(array $k, array $p, string $fid, int $tk): array
{
    $wolne = max(0.0, $p['ilosc_t'] - $p['dost_t']);
    $e = $k['etapy'][$k['etap']] ?? null;
    if ($wolne <= 0 || !$e || $e['do_s'] === null || $tk >= $e['od_s'] + intdiv($e['do_s'] - $e['od_s'], 2)) return [$wolne, false];
    $limit = max(0.0, $k['udzial_max'] * $p['ilosc_t'] - ($p['firmy'][$fid]['t'] ?? 0.0));
    return $limit < $wolne ? [$limit, true] : [$wolne, false];
}

// Rozładunek do kontraktów planety. $n: noga trasy. Zapis do bazy robi potem ktr_zapisz().
// Zwraca: t, kr (zapłata teraz), cena (średnia kr/t), nazwy kontraktów, przelewy [[kr, tytuł]], szuka (czy etap używa towaru), limit.
function ktr_dostawa(array &$K, array $n, string $fid, int $planeta, float $ile, int $tk, float $ladownosc, float $cA, float $cB, array $bon): array
{
    $w = ['t' => 0.0, 'kr' => 0, 'cena' => $cB, 'nazwy' => [], 'przelewy' => [], 'szuka' => false, 'limit' => false];
    $rynek = null;
    foreach ($K as $id => $k) {
        if ($k['status'] !== 'otwarty' || $k['planeta_id'] !== $planeta) continue;
        foreach ($k['pozycje'] as $pid => $p) {
            if ($p['etap'] !== $k['etap'] || $p['towar'] !== (string) $n['towar'] || ($p['lekkie'] && ($ladownosc <= 0 || $ladownosc > KTR_LEKKI_T))) continue;
            [$wolne, $limit] = ktr_wolne($K[$id], $p, $fid, $tk);
            if ($p['ilosc_t'] - $p['dost_t'] >= 0.05) $w['szuka'] = true;
            $t = round(min($ile - $w['t'], floor($wolne * 10 + 1e-6) / 10), 1);
            if ($limit && $ile - $w['t'] > $wolne) $w['limit'] = true;
            if ($t < 0.1) continue;
            $rynek ??= ttd_rynek((string) $n['b_nazwa'], (string) $n['towar'], $tk);
            [$stawka, $potem] = ktr_stawka($k, $rynek, $cA, $cB, $bon);
            $kr = (int) round($t * $stawka);
            $czeka = (int) round($t * $potem);
            $x = &$K[$id]['pozycje'][$pid];
            $x['dost_t'] = round($x['dost_t'] + $t, 1);
            $f = $x['firmy'][$fid] ?? ['t' => 0.0, 'kr' => 0, 'czeka' => 0, 'ost' => 0];
            $x['firmy'][$fid] = ['t' => $f['t'] + $t, 'kr' => $f['kr'] + $kr, 'czeka' => $f['czeka'] + $czeka, 'ost' => max($f['ost'], $tk)];
            $x['zmiany'][$fid] = true;
            unset($x);
            $w['t'] = round($w['t'] + $t, 1);
            $w['kr'] += $kr;
            $w['nazwy'][$id] = ktr_okret($k, $k['sztuka']);
            $w['przelewy'][] = [$kr, ktr_tytul($k) . ': rozładunek ' . sl_data_gry($tk) . ', ' . number_format($t, 0, ',', ' ') . ' t × ' . number_format($stawka, 2, ',', ' ') . ' kr/t'];
        }
    }
    if ($w['t'] > 0) $w['cena'] = round($w['kr'] / $w['t'], 2);
    return $w;
}

// Zapis dostaw i postępu: kończy etap, gdy ma komplet, zaczyna następny etap albo następny okręt serii.
// Zwraca [przelewy [[firma, kr, tytuł]], powiadomienia [[firma, tytuł, treść]]]; wykonuje je wołający (w swojej transakcji i po niej).
function ktr_zapisz(array &$K, int $t): array
{
    $db = polaczenie_bazy();
    $przelewy = $powiadom = [];
    $qp = $db->prepare('UPDATE gosp_kontrakty_pozycje SET dostarczono_t = ? WHERE id = ?');
    $qd = $db->prepare('INSERT INTO gosp_kontrakty_dostawy (pozycja_id, firma_id, ilosc_t, wyplacono_kr, czeka_kr, ostatnia_s) VALUES (?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE ilosc_t = VALUES(ilosc_t), wyplacono_kr = VALUES(wyplacono_kr), czeka_kr = VALUES(czeka_kr), ostatnia_s = VALUES(ostatnia_s)');
    foreach ($K as &$k) {
        if ($k['status'] !== 'otwarty') continue;
        foreach ($k['pozycje'] as $pid => &$p) {
            if (!$p['zmiany']) continue;
            $qp->execute([$p['dost_t'], $pid]);
            foreach (array_keys($p['zmiany']) as $fid) { $f = $p['firmy'][$fid]; $qd->execute([$pid, (string) $fid, round($f['t'], 1), $f['kr'], $f['czeka'], $f['ost']]); }
            $p['zmiany'] = [];
        }
        unset($p);
        $etap = array_filter($k['pozycje'], fn($p) => $p['etap'] === $k['etap']);
        $koniecEtapu = !array_filter($etap, fn($p) => $p['ilosc_t'] - $p['dost_t'] >= 0.05);
        if ($koniecEtapu) ktr_koniec_etapu($k, $t, $przelewy, $powiadom);
        $postep = $k['status'] === 'ukonczony' ? 100 : ktr_postep($k);
        if ($koniecEtapu || $postep !== $k['postep']) {
            $k['postep'] = $postep;
            $db->prepare('UPDATE gosp_kontrakty SET sztuka = ?, etap = ?, status = ?, postep = ?, koniec_s = ? WHERE id = ?')->execute([$k['sztuka'], $k['etap'], $k['status'], $postep, $k['koniec_s'], $k['id']]);
            ktr_dok($k);
        }
    }
    unset($k);
    return [$przelewy, $powiadom];
}

// Premia za etap dla każdej firmy, gdy ostatnia dostawa zmieściła się w terminie; po terminie czekająca premia przepada.
function ktr_premie(array &$k, bool $wTerminie, string $za, array &$przelewy): array
{
    $qd = polaczenie_bazy()->prepare('UPDATE gosp_kontrakty_dostawy SET wyplacono_kr = wyplacono_kr + ?, czeka_kr = 0 WHERE pozycja_id = ? AND firma_id = ?');
    $firmy = [];
    foreach ($k['pozycje'] as $pid => &$p) {
        if ($p['etap'] !== $k['etap']) continue;
        foreach ($p['firmy'] as $fid => &$f) {
            $fid = (string) $fid;
            $firmy[$fid] = ($firmy[$fid] ?? 0) + ($wTerminie ? $f['czeka'] : 0);
            if ($f['czeka'] > 0) $qd->execute([$wTerminie ? $f['czeka'] : 0, $pid, $fid]);
            if ($wTerminie) $f['kr'] += $f['czeka'];
            $f['czeka'] = 0;
        }
        unset($f);
    }
    unset($p);
    foreach ($firmy as $fid => $kr) if ($kr > 0) $przelewy[] = [(string) $fid, $kr, ktr_tytul($k) . ": premia za etap {$za} w terminie"];
    return $firmy;
}

function ktr_koniec_etapu(array &$k, int $t, array &$przelewy, array &$powiadom): void
{
    $db = polaczenie_bazy();
    $e = $k['etapy'][$k['etap']];
    $ostatnia = 0;
    foreach ($k['pozycje'] as $p) if ($p['etap'] === $k['etap']) foreach ($p['firmy'] as $f) $ostatnia = max($ostatnia, $f['ost']);
    $koniec = $ostatnia ?: $t;
    $wTerminie = $e['do_s'] === null || $koniec <= $e['do_s'];
    $okret = ktr_okret($k, $k['sztuka']);
    $firmy = ktr_premie($k, $wTerminie, $e['nazwa'], $przelewy);
    $db->prepare('UPDATE gosp_kontrakty_etapy SET koniec_s = ?, w_terminie = ? WHERE kontrakt_id = ? AND sztuka = ? AND etap = ?')->execute([$koniec, (int) $wTerminie, $k['id'], $k['sztuka'], $k['etap']]);
    $start = $db->prepare('UPDATE gosp_kontrakty_etapy SET od_s = ?, do_s = ? WHERE kontrakt_id = ? AND sztuka = ? AND etap = ?');
    $dalej = '';
    if (isset($k['etapy'][$k['etap'] + 1])) {
        $k['etap']++;
        $n = &$k['etapy'][$k['etap']];
        [$n['od_s'], $n['do_s']] = [$t, $t + (int) round($n['dni'] * 86400)];
        $start->execute([$n['od_s'], $n['do_s'], $k['id'], $k['sztuka'], $k['etap']]);
        $dalej = "Teraz: {$n['nazwa']}.";
        unset($n);
    } else {
        // Okręt gotowy: wiadomość dostają wszyscy wykonawcy, także ci z wcześniejszych etapów.
        foreach ($k['pozycje'] as $p) foreach (array_keys($p['firmy']) as $fid) $firmy[(string) $fid] ??= 0;
        if ($k['sztuka'] < $k['seria']) {
            $db->prepare('INSERT INTO gosp_kontrakty_etapy (kontrakt_id, sztuka, etap, nazwa, dni) SELECT kontrakt_id, sztuka + 1, etap, nazwa, dni FROM gosp_kontrakty_etapy WHERE kontrakt_id = ? AND sztuka = ?')->execute([$k['id'], $k['sztuka']]);
            $db->prepare('INSERT INTO gosp_kontrakty_pozycje (kontrakt_id, sztuka, etap, towar, lekkie, ilosc_t) SELECT kontrakt_id, sztuka + 1, etap, towar, lekkie, ilosc_t FROM gosp_kontrakty_pozycje WHERE kontrakt_id = ? AND sztuka = ?')->execute([$k['id'], $k['sztuka']]);
            $k['sztuka']++;
            $k['etap'] = 1;
            $start->execute([$t, $t + (int) round($k['etapy'][1]['dni'] * 86400), $k['id'], $k['sztuka'], 1]);
            $k['pozycje'] = []; // nowy okręt: postęp od zera, pozycje wczyta następne rozliczenie
            $dalej = 'Stocznia zaczyna następny: ' . ktr_okret($k, $k['sztuka']) . '.';
        } else {
            $k['status'] = 'ukonczony';
            $k['koniec_s'] = $t;
            $dalej = 'Kontrakt zakończony.';
        }
        $okret .= ' jest gotowy';
    }
    foreach ($firmy as $fid => $kr) {
        $powiadom[] = [(string) $fid, "Kontrakt Imperialny: {$okret}", "Etap {$e['nazwa']} zakończony " . ($wTerminie ? 'w terminie. Premia: ' . number_format($kr, 0, ',', ' ') . ' kr.' : 'po terminie, więc premia za etap przepadła.') . " {$dalej}"];
    }
}

// Postęp budowy w doku na pierścieniu stoczni (api/doki.php). Zmienia tylko stanowisko w budowie.
function ktr_dok(array $k): void
{
    if (!$k['stanowisko_id'] || !tabela_sql_dostepna('stocznia_stanowiska')) return;
    $opis = 'Kontrakt: ' . ktr_okret($k, $k['sztuka']) . ($k['status'] === 'ukonczony' ? ', gotowy' : ($k['status'] === 'zamkniety' ? ', budowa wstrzymana' : ', ' . mb_strtolower($k['etapy'][$k['etap']]['nazwa'] ?? '')));
    polaczenie_bazy()->prepare("UPDATE stocznia_stanowiska SET postep = ?, opis = ? WHERE id = ? AND stan = 'budowa' AND obiekt_id IS NULL")->execute([$k['postep'], mb_substr($opis, 0, 200), $k['stanowisko_id']]);
}

// Przelewy i powiadomienia spoza rozliczenia kursów (działania MG). W transakcji wołającego.
function ktr_wyplac(array $przelewy): void
{
    if (!$przelewy) return;
    $nazwy = bank_wlasciciele();
    bank_zmien(function (&$bank) use ($przelewy, $nazwy) {
        foreach ($przelewy as [$fid, $kr, $tytul]) if (isset($nazwy['f:' . $fid])) bank_uznaj($bank, 'f:' . $fid, $kr, KTR_PLATNIK, $tytul, $nazwy, ['swiat' => 'tlo', 'rodzaj' => 'kontrakt']);
    });
}

// ---------- projektant tras ----------

// Stawka kontraktu dla nogi trasy: ['stawka', 'potem' (kr/t), 'wolne_t'] albo null, gdy bieżący etap nie przyjmie teraz tego towaru.
function ktr_dla_nogi(array $n, array $ceny, array $bon, string $fid, float $ladownosc, int $t): ?array
{
    static $otwarte = null;
    $otwarte ??= ktr_wczytaj();
    $w = null;
    foreach ($otwarte as $k) {
        if (mb_strtolower($k['planeta']) !== mb_strtolower((string) $n['b_nazwa'])) continue;
        foreach ($k['pozycje'] as $p) {
            if ($p['etap'] !== $k['etap'] || $p['towar'] !== (string) $n['towar'] || ($p['lekkie'] && ($ladownosc <= 0 || $ladownosc > KTR_LEKKI_T))) continue;
            [$wolne] = ktr_wolne($k, $p, $fid, $t);
            if ($wolne < 0.1) continue;
            if ($w === null) {
                [$stawka, $potem] = ktr_stawka($k, ttd_rynek((string) $n['b_nazwa'], (string) $n['towar'], $t), (float) $ceny['a'], (float) $ceny['b'], $bon);
                $w = ['stawka' => $stawka, 'potem' => round($potem, 2), 'wolne_t' => 0.0];
            }
            $w['wolne_t'] = round($w['wolne_t'] + $wolne, 1);
        }
    }
    return $w;
}

// ---------- widok gracza ----------

// Wykonawcy wszystkich okrętów podanych kontraktów: [kontrakt][sztuka] => [[firma, t], ...] od największych dostaw.
function ktr_wykonawcy(array $ids): array
{
    if (!$ids) return [];
    $w = [];
    foreach (polaczenie_bazy()->query('SELECT p.kontrakt_id, p.sztuka, d.firma_id, SUM(d.ilosc_t) AS t FROM gosp_kontrakty_dostawy d JOIN gosp_kontrakty_pozycje p ON p.id = d.pozycja_id
        WHERE p.kontrakt_id IN (' . implode(',', array_map('intval', $ids)) . ') GROUP BY p.kontrakt_id, p.sztuka, d.firma_id ORDER BY SUM(d.ilosc_t) DESC')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $w[(int) $r['kontrakt_id']][(int) $r['sztuka']][] = [(string) $r['firma_id'], (float) $r['t']];
    }
    return $w;
}

function ktr_lista(array $K, array $mojeFirmy, int $t): array
{
    if (!$K) return [];
    $nazwy = array_column(wczytaj('firmy', firmy_puste())['firmy'] ?? [], 'nazwa', 'id');
    $wykonawcy = ktr_wykonawcy(array_keys($K));
    $osoby = fn(array $l) => array_map(fn($x) => ['firma' => (string) ($nazwy[$x[0]] ?? '(firma rozwiązana)'), 't' => round($x[1], 1), 'moja' => isset($mojeFirmy[$x[0]])], $l);
    $konce = [];
    foreach (polaczenie_bazy()->query('SELECT kontrakt_id, sztuka, MAX(koniec_s) AS k FROM gosp_kontrakty_etapy WHERE kontrakt_id IN (' . implode(',', array_keys($K)) . ') GROUP BY kontrakt_id, sztuka HAVING SUM(koniec_s IS NULL) = 0')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $konce[(int) $r['kontrakt_id']][(int) $r['sztuka']] = (int) $r['k'];
    }
    $towary = rynek_towary();
    $w = [];
    foreach ($K as $id => $k) {
        $etapy = [];
        foreach ($k['etapy'] as $nr => $e) $etapy[$nr] = $e + ['pozycje' => []];
        foreach ($k['pozycje'] as $pid => $p) {
            $x = ['id' => $pid, 'towar' => $p['towar'], 'nazwa' => $towary[$p['towar']]['nazwa'] ?? $p['towar'], 'kategoria' => $towary[$p['towar']]['kategoria'] ?? '', 'lekkie' => $p['lekkie'], 'ilosc_t' => $p['ilosc_t'], 'dost_t' => $p['dost_t'], 'moje' => []];
            foreach ($p['firmy'] as $fid => $f) if (isset($mojeFirmy[$fid])) $x['moje'][] = ['firma_id' => (string) $fid, 'firma' => (string) ($nazwy[$fid] ?? ''), 't' => round($f['t'], 1), 'kr' => $f['kr'], 'czeka' => $f['czeka']];
            if ($k['status'] === 'otwarty' && $p['etap'] >= $k['etap']) {
                $r = ttd_rynek($k['planeta'], $p['towar'], $t);
                [$stawka, $potem] = ktr_stawka($k, $r, 0.0, 0.0, ['cena' => 0.0]);
                $x += ['stawka' => $stawka, 'potem' => round($potem, 2)];
            }
            $etapy[$p['etap']]['pozycje'][] = $x;
        }
        $gotowe = [];
        foreach ($konce[$id] ?? [] as $sztuka => $koniec) $gotowe[] = ['nazwa' => ktr_okret($k, $sztuka), 'koniec_s' => $koniec, 'wykonawcy' => $osoby($wykonawcy[$id][$sztuka] ?? [])];
        $e = $k['etapy'][$k['etap']] ?? null;
        $w[] = ['id' => $id, 'okret' => ktr_okret($k, $k['sztuka']), 'typ' => $k['typ'], 'opis' => $k['opis'], 'planeta' => $k['planeta'], 'seria' => $k['seria'], 'sztuka' => $k['sztuka'], 'status' => $k['status'],
            'postep' => $k['postep'], 'etap' => $k['etap'], 'premia' => $k['premia'], 'na_koniec' => $k['na_koniec'], 'udzial_max' => $k['udzial_max'],
            'limit_do_s' => $e && $e['do_s'] !== null && $k['udzial_max'] < 1 ? $e['od_s'] + intdiv($e['do_s'] - $e['od_s'], 2) : null, 'od_s' => $k['od_s'], 'koniec_s' => $k['koniec_s'],
            'etapy' => array_values($etapy), 'wykonawcy' => $osoby($wykonawcy[$id][$k['sztuka']] ?? []), 'gotowe' => array_slice(array_reverse($gotowe), 0, 10), 'stanowisko_id' => $k['stanowisko_id'], 'auto' => $k['auto'], 'nazwy' => $k['nazwy']];
    }
    return $w;
}

// ---------- ranking: zbudowane ISD ----------

// Lista prestiżu Imperium (zakładka rankingów, ttd_ranking): okręty od pierwszego z procentem budowy i udziałem graczy.
// Udział liczy się tak jak postęp budowy (ktr_postep): każdy etap okrętu waży tyle samo, w etapie każda pozycja tyle samo.
// Dzięki temu udziały graczy i Skarbu Imperium (wykupiona nadwyżka) sumują się do procentu budowy, a tani durastal nie
// przykrywa elektroniki. Firma liczy się swojemu właścicielowi; wynik gracza to suma udziałów, 1 = cały okręt.
function ktr_prestiz(array $u): array
{
    if (!ttd_kol_kontrakt()) return ['gotowe' => false, 'gracze' => [], 'okrety' => []];
    $db = polaczenie_bazy();
    $isd = "(k.typ LIKE '%Imperial%' OR k.typ LIKE '%ISD%')";
    $firmy = [];
    $postacie = bank_postacie();
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        $wl = [];
        foreach ($f['czlonkowie'] ?? [] as $c) if (($c['rola'] ?? '') === 'wlasciciel' && isset($postacie[$c['uid']])) $wl[(string) $c['uid']] = (string) $postacie[$c['uid']];
        ksort($wl);
        $firmy['f' . $f['id']] = ['klucz' => $wl ? 'g' . implode('|', array_keys($wl)) : 'f' . $f['id'], 'gracz' => implode(', ', $wl), 'firma' => (string) $f['nazwa'], 'moja' => in_array(firma_rola($f, (string) $u['id']), TTD_ROLE_ZARZADU, true)];
    }
    $dostawy = [];
    foreach ($db->query("SELECT d.pozycja_id, d.firma_id, d.ilosc_t FROM gosp_kontrakty_dostawy d JOIN gosp_kontrakty_pozycje p ON p.id = d.pozycja_id JOIN gosp_kontrakty k ON k.id = p.kontrakt_id WHERE {$isd}")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $dostawy[(int) $r['pozycja_id']]['f' . $r['firma_id']] = (float) $r['ilosc_t'];
    }
    $czasy = [];
    foreach ($db->query("SELECT e.kontrakt_id, e.sztuka, MIN(e.od_s) AS od_s, MAX(e.koniec_s) AS koniec_s FROM gosp_kontrakty_etapy e JOIN gosp_kontrakty k ON k.id = e.kontrakt_id WHERE {$isd} GROUP BY e.kontrakt_id, e.sztuka")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $czasy[$r['kontrakt_id'] . '|' . $r['sztuka']] = [(int) $r['od_s'], (int) $r['koniec_s']];
    }
    $okrety = [];
    foreach ($db->query("SELECT k.id, k.typ, k.nazwy, k.seria, k.planeta, k.planeta_id, k.status, k.sztuka AS teraz, p.id AS pozycja, p.sztuka, p.etap, p.ilosc_t, p.dostarczono_t
        FROM gosp_kontrakty_pozycje p JOIN gosp_kontrakty k ON k.id = p.kontrakt_id WHERE {$isd}")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $o = &$okrety[$r['id'] . '|' . $r['sztuka']];
        $o ??= ['k' => $r, 'etapy' => []];
        $o['etapy'][(int) $r['etap']][(int) $r['pozycja']] = [(float) $r['ilosc_t'], (float) $r['dostarczono_t']];
        unset($o);
    }
    uksort($okrety, fn($a, $b) => ($czasy[$a][0] ?? 0) <=> ($czasy[$b][0] ?? 0) ?: strnatcmp($a, $b));
    $gracze = [];
    $w = [];
    foreach ($okrety as $klucz => $o) {
        $k = $o['k'];
        if (!mapa_planeta_widoczna((int) $k['planeta_id'], $u)) continue;
        $udzialy = [];
        $razem = 0.0;
        foreach ($o['etapy'] as $poz) foreach ($poz as $pid => [$ilosc, $dost]) {
            $waga = 1 / (count($o['etapy']) * count($poz) * max(0.1, $ilosc, $dost));
            $razem += $dost * $waga;
            foreach ($dostawy[$pid] ?? [] as $fid => $t) $udzialy[$fid] = ($udzialy[$fid] ?? 0.0) + $t * $waga;
        }
        $gotowy = $k['status'] === 'ukonczony' || (int) $k['sztuka'] < (int) $k['teraz'];
        $tu = [];
        foreach ($udzialy as $fid => $x) {
            $f = $firmy[$fid] ?? ['klucz' => $fid, 'gracz' => '', 'firma' => '(firma rozwiązana)', 'moja' => false];
            $g = $tu[$f['klucz']] ?? ['gracz' => $f['gracz'], 'firmy' => [], 'moja' => false, 'udzial' => 0.0, 'okretow' => 1];
            $tu[$f['klucz']] = ['firmy' => $g['firmy'] + [$f['firma'] => true], 'moja' => $g['moja'] || $f['moja'], 'udzial' => $g['udzial'] + $x] + $g;
        }
        foreach ($tu as $kto => $x) {
            $g = $gracze[$kto] ?? ['firmy' => [], 'moja' => false, 'udzial' => 0.0, 'okretow' => 0];
            $gracze[$kto] = ['gracz' => $x['gracz'], 'firmy' => $g['firmy'] + $x['firmy'], 'moja' => $g['moja'] || $x['moja'], 'udzial' => $g['udzial'] + $x['udzial'], 'okretow' => $g['okretow'] + 1];
        }
        $w[] = ['nr' => count($w) + 1, 'nazwa' => ktr_okret($k, (int) $k['sztuka']), 'planeta' => (string) $k['planeta'], 'stan' => $gotowy ? 'gotowy' : ($k['status'] === 'zamkniety' ? 'przerwany' : 'budowa'),
            'procent' => $gotowy ? 100 : min(99, (int) floor(100 * $razem + 1e-6)), 'koniec_s' => $gotowy ? ($czasy[$klucz][1] ?? null) : null,
            'imperium' => round(100 * max(0.0, $razem - array_sum($udzialy)), 1), 'gracze' => ktr_prestiz_lista($tu, 100)];
    }
    return ['gotowe' => true, 'gracze' => ktr_prestiz_lista($gracze, 1), 'okrety' => $w];
}

// Od największego udziału; równe wyniki dzielą miejsce.
function ktr_prestiz_lista(array $l, int $razy): array
{
    usort($l, fn($a, $b) => $b['udzial'] <=> $a['udzial'] ?: strcmp($a['gracz'], $b['gracz']));
    $w = [];
    foreach ($l as $i => $x) {
        $miejsce = $i && abs($x['udzial'] - $l[$i - 1]['udzial']) < 1e-9 ? $w[$i - 1]['miejsce'] : $i + 1;
        $w[] = ['miejsce' => $miejsce, 'gracz' => $x['gracz'], 'firmy' => array_map('strval', array_keys($x['firmy'])), 'moja' => $x['moja'], 'udzial' => round($razy * $x['udzial'], 2), 'okretow' => $x['okretow']];
    }
    return $w;
}

// ---------- kalkulator MG ----------

// Ile ton na dobę wożą teraz działające trasy graczy: [wszystkie, w tym małe statki]. Gdy nic nie lata: pół ładowności flot.
function ktr_przewozy(): array
{
    $ladownosc = [];
    $floty = [0.0, 0.0];
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        if (firma_npc($f)) continue;
        foreach ($f['dane']['flota'] ?? [] as $s) {
            $t = (float) ($s['ladownosc'] ?? 0);
            $ladownosc[$f['id'] . '|' . ($s['id'] ?? '')] = $t;
            $floty[0] += $t / 2;
            if ($t > 0 && $t <= KTR_LEKKI_T) $floty[1] += $t / 2;
        }
    }
    $w = [0.0, 0.0];
    foreach (polaczenie_bazy()->query("SELECT firma_id, statek_id, ilosc_t" . (ttd_kol_powrot() ? ', p_ilosc_t' : ', 0 AS p_ilosc_t') . ", obieg_s FROM ttd_trasy WHERE status = 'aktywna' AND obieg_s > 0")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $t = ((float) $r['ilosc_t'] + (float) $r['p_ilosc_t']) * 86400 / max(3600, (int) $r['obieg_s']);
        $w[0] += $t;
        $l = $ladownosc[$r['firma_id'] . '|' . $r['statek_id']] ?? 0.0;
        if ($l > 0 && $l <= KTR_LEKKI_T) $w[1] += $t;
    }
    return ['doba_t' => $w[0] > 0 ? $w[0] : $floty[0], 'lekkie_t' => $w[0] > 0 ? $w[1] : $floty[1], 'z_tras' => $w[0] > 0];
}

// Towar dla kalkulatora: cena nienasyconego rynku, marża, ile i po ile dają producenci. 'dobowo_t' to zakup, który podnosi ceny u źródeł
// o pół marży: zapas wraca o połowę co dwa dni, więc rynek oddaje bez większej zwyżki ok. 0,35 swojej głębokości na dobę.
function ktr_towar(string $planeta, string $towar, int $t): array
{
    $r = ttd_rynek($planeta, $towar, $t);
    $zapas = ttd_zapas($planeta, $towar, $t);
    $q = polaczenie_bazy()->prepare('SELECT planeta FROM gosp_rynek WHERE towar = ? AND obieg = ? AND produkcja_t_doba > zuzycie_t_doba AND planeta <> ? ORDER BY produkcja_t_doba DESC LIMIT 8');
    $q->execute([$towar, TTD_OBIEG, $planeta]);
    $cena = $glebia = 0.0;
    $zrodla = [];
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $p) {
        if (!publ_jawna((string) $p)) continue;
        $x = ttd_rynek((string) $p, $towar, $t);
        $cena += ttd_cena($x, 0.0) * $x['glebia'];
        $glebia += $x['glebia'];
        $zrodla[] = (string) $p;
    }
    $tw = rynek_towary()[$towar];
    return ['towar' => $towar, 'nazwa' => $tw['nazwa'], 'cena' => ttd_cena($r, 0.0), 'cena_teraz' => ttd_cena($r, $zapas), 'marza' => round($r['marza'], 4), 'glebia' => round($r['glebia'], 1),
        'zrodlo_cena' => $glebia > 0 ? round($cena / $glebia, 2) : null, 'zrodla' => array_slice($zrodla, 0, 4), 'dobowo_t' => round(0.35 * $glebia, 1), 'na_miejscu' => $r['prod'] > $r['zuz']];
}

// Zaokrąglenie ilości do dwóch cyfr znaczących.
function ktr_ladnie(float $t): float
{
    if ($t < 1) return 0.0;
    $p = 10 ** max(0, (int) floor(log10($t)) - 1);
    return (float) (round($t / $p) * $p);
}

function ktr_propozycja(string $planeta, float $dni, int $t, float $udzial = KTR_UDZIAL_FLOTY): array
{
    $w = ktr_przewozy();
    $etapy = [];
    $szablon = KTR_SZABLON;
    foreach ($szablon as $s) {
        $towary = [];
        foreach ($s['towary'] as $k) {
            if (!isset(rynek_towary()[$k])) continue;
            $x = ktr_towar($planeta, $k, $t);
            if (!$x['na_miejscu'] && $x['zrodlo_cena'] !== null) $towary[] = $x; // tego, co stocznia robi sama, nie trzeba wozić
        }
        if ($towary) $etapy[] = ['nazwa' => $s['nazwa'], 'towary' => $towary];
    }
    $naEtap = $etapy ? $dni / count($etapy) : $dni;
    foreach ($etapy as &$e) {
        $suma = array_sum(array_column($e['towary'], 'glebia')) ?: 1.0;
        $poz = [];
        foreach ($e['towary'] as $x) {
            // Podział według głębokości rynków: tanich towarów dużo, drogich mało.
            $ilosc = min($udzial * $w['doba_t'] * $naEtap * $x['glebia'] / $suma, $x['dobowo_t'] * $naEtap);
            $lekkie = $x['towar'] === 'elektronika' ? ktr_ladnie(min($ilosc / 2, $udzial * $w['lekkie_t'] * $naEtap)) : 0.0;
            if ($lekkie >= 1) $poz[] = $x + ['ilosc_t' => $lekkie, 'lekkie' => true];
            $poz[] = $x + ['ilosc_t' => max(1.0, ktr_ladnie($ilosc - $lekkie)), 'lekkie' => false];
        }
        $e = ['nazwa' => $e['nazwa'], 'dni' => round($naEtap, 1), 'pozycje' => $poz];
    }
    unset($e);
    return ['etapy' => $etapy, 'przewozy' => ['doba_t' => round($w['doba_t']), 'lekkie_t' => round($w['lekkie_t']), 'z_tras' => $w['z_tras']]];
}

// Rynki, które gracze nasycili: o ile marż spadła cena przez leżący zapas. Najpierw te, które spadły najbardziej.
function ktr_nasycone(int $t): array
{
    $w = [];
    foreach (polaczenie_bazy()->query('SELECT z.planeta, z.towar, z.zapas_t, z.czas_s FROM ttd_zapasy z JOIN gosp_towary g ON g.kod = z.towar WHERE z.zapas_t > 0 ORDER BY z.zapas_t * g.cena_bazowa_kr_t DESC LIMIT 150')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $zapas = (float) $r['zapas_t'] * 0.5 ** (max(0, $t - (int) $r['czas_s']) / TTD_ZAPAS_POLOKRES_S);
        $x = ttd_rynek((string) $r['planeta'], (string) $r['towar'], $t);
        $spadek = 0.5 * $zapas / max(0.01, $x['glebia']);
        if ($spadek < 0.25) continue;
        $w[] = ['planeta' => (string) $r['planeta'], 'stocznia' => isset(TTD_POCHYLNIE[$r['planeta']]), 'towar' => rynek_towary()[$r['towar']]['nazwa'] ?? (string) $r['towar'], 'zapas_t' => round($zapas), 'spadek' => round($spadek, 2),
            'cena' => ttd_cena($x, $zapas), 'cena_pelna' => ttd_cena($x, 0.0)];
    }
    usort($w, fn($a, $b) => $b['spadek'] <=> $a['spadek']);
    return array_slice($w, 0, 20);
}

// Doki w budowie na pierścieniach: do wyboru w formularzu MG (bez zajętych przez inny otwarty kontrakt).
function ktr_doki(): array
{
    if (!tabela_sql_dostepna('stocznia_stanowiska')) return [];
    return array_map(fn($r) => ['id' => (int) $r['id'], 'planeta' => (string) $r['planeta'], 'opis' => $r['oznaczenie'] . ': ' . $r['opis']],
        polaczenie_bazy()->query("SELECT s.id, s.oznaczenie, s.opis, p.nazwa AS planeta FROM stocznia_stanowiska s JOIN lokalizacje l ON l.id = s.lokalizacja_id JOIN mapa_planety p ON p.id = l.planeta_id
            WHERE s.stan = 'budowa' AND s.obiekt_id IS NULL AND s.id NOT IN (SELECT stanowisko_id FROM gosp_kontrakty WHERE status = 'otwarty' AND stanowisko_id IS NOT NULL)
            ORDER BY p.nazwa, s.sektor, s.numer LIMIT 300")->fetchAll(PDO::FETCH_ASSOC));
}

// ---------- działania MG ----------

function ktr_nowy(array $u, array $w): int
{
    $powod = gosp_powod();
    $tekst = fn($v, int $n) => mb_substr(is_scalar($v) ? trim((string) $v) : '', 0, $n);
    $p = rynek_planeta_mapy($tekst($w['planeta'] ?? '', 160)) ?? blad('Nie ma takiej planety.', 404);
    $typ = $tekst($w['typ'] ?? '', 120);
    if (mb_strlen($typ) < 3) blad('Podaj typ okrętu.');
    $seria = (int) (rynek_liczba($w['seria'] ?? null, 1, 100, 'Liczba okrętów') ?? 1);
    $zasady = ktr_zasady($w);
    $etapy = [];
    foreach (is_array($w['etapy'] ?? null) ? array_slice(array_values($w['etapy']), 0, 8) : [] as $e) {
        if (!is_array($e)) continue;
        $nazwa = $tekst($e['nazwa'] ?? '', 80);
        $nr = count($etapy) + 1;
        if ($nazwa === '') blad("Etap {$nr}: podaj nazwę.");
        $dni = rynek_liczba($e['dni'] ?? null, 0.5, 3680, "{$nazwa}: termin w dniach") ?? blad("{$nazwa}: podaj termin w dniach.");
        $poz = [];
        foreach (is_array($e['pozycje'] ?? null) ? array_slice(array_values($e['pozycje']), 0, 12) : [] as $x) {
            $towar = $tekst(is_array($x) ? $x['towar'] ?? '' : '', 40);
            if (!isset(rynek_towary()[$towar])) blad("{$nazwa}: nie ma takiego towaru.", 404);
            $ilosc = rynek_liczba($x['ilosc_t'] ?? null, 1, 1e11, "{$nazwa}: ilość") ?? blad("{$nazwa}: podaj ilość.");
            $klucz = $towar . '|' . (int) !empty($x['lekkie']);
            if (isset($poz[$klucz])) blad("{$nazwa}: ten sam towar jest wpisany dwa razy.");
            $poz[$klucz] = [$towar, (int) !empty($x['lekkie']), round($ilosc, 1)];
        }
        if (!$poz) blad("{$nazwa}: dodaj co najmniej jeden towar.");
        $etapy[] = [$nazwa, $dni, $poz];
    }
    if (!$etapy) blad('Dodaj co najmniej jeden etap.');
    $nazwy = implode("\n", array_slice(array_values(array_filter(array_map(fn($n) => mb_substr(trim($n), 0, 60), preg_split('/[\n,;]+/u', $tekst($w['nazwy'] ?? '', 2000)) ?: []), fn($n) => $n !== '')), 0, $seria));
    $dok = (int) ($w['stanowisko_id'] ?? 0) ?: null;
    $id = gosp_transakcja(function () use ($u, $w, $tekst, $p, $typ, $seria, $zasady, $etapy, $nazwy, $dok, $powod) {
        if ($dok !== null && !in_array([$dok, $p['nazwa']], array_map(fn($d) => [$d['id'], $d['planeta']], ktr_doki()), true)) blad('Ten dok jest zajęty albo leży na innej planecie.', 409);
        $id = ktr_zaloz($p, $typ, $nazwy, $tekst($w['opis'] ?? '', 1000), $dok, $seria, $zasady, $etapy, (string) $u['id'], czas_teraz());
        ktr_dok(ktr_wczytaj('id = ?', [$id], true)[$id]);
        gosp_mg_zapisz($u, 'mg_kontrakt_nowy', 'kontrakt', (string) $id, $powod, null, ['planeta' => $p['nazwa'], 'typ' => $typ, 'seria' => $seria] + $zasady + ['etapy' => array_map(fn($e) => [$e[0], $e[1], array_values($e[2])], $etapy)]);
        return $id;
    });
    ktr_oglos($p['nazwa'], 'Kontrakt Imperialny: ' . $typ, "Imperium buduje na {$p['nazwa']} i szuka przewoźników. Szczegóły: mapa, Transport, zakładka Kontrakty.");
    return $id;
}

// Wiersze nowego kontraktu, w transakcji wołającego. $mg = '': zlecił automat.
function ktr_zaloz(array $p, string $typ, string $nazwy, string $opis, ?int $dok, int $seria, array $zasady, array $etapy, string $mg, int $t): int
{
    $db = polaczenie_bazy();
    $db->prepare('INSERT INTO gosp_kontrakty (typ, nazwy, opis, planeta_id, planeta, stanowisko_id, seria, premia, na_koniec, udzial_max, od_s, mg_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
        ->execute([$typ, $nazwy, $opis, $p['id'], $p['nazwa'], $dok, $seria, $zasady['premia'], $zasady['na_koniec'], $zasady['udzial_max'], $t, $mg]);
    $id = (int) $db->lastInsertId();
    foreach ($etapy as $i => [$nazwa, $dni, $poz]) {
        $db->prepare('INSERT INTO gosp_kontrakty_etapy (kontrakt_id, sztuka, etap, nazwa, dni, od_s, do_s) VALUES (?,1,?,?,?,?,?)')->execute([$id, $i + 1, $nazwa, $dni, $i ? null : $t, $i ? null : $t + (int) round($dni * 86400)]);
        foreach ($poz as [$towar, $lekkie, $ilosc]) $db->prepare('INSERT INTO gosp_kontrakty_pozycje (kontrakt_id, sztuka, etap, towar, lekkie, ilosc_t) VALUES (?,1,?,?,?,?)')->execute([$id, $i + 1, $towar, $lekkie, $ilosc]);
    }
    return $id;
}

// Wiadomość do firm ze statkami. Tajnej planety nie zdradzamy nikomu, kto jej nie widzi.
function ktr_oglos(string $planeta, string $tytul, string $tresc): void
{
    if (!publ_jawna($planeta)) return;
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        if (!empty($f['dane']['flota']) && !firma_npc($f)) ttd_powiadom_firme((string) $f['id'], 'ttd', $tytul, $tresc);
    }
}

function ktr_zasady(array $w): array
{
    return ['premia' => rynek_liczba($w['premia'] ?? null, 0, 3, 'Premia') ?? 0.5, 'na_koniec' => rynek_liczba($w['na_koniec'] ?? null, 0, 1, 'Część premii po etapie') ?? 0.3,
        'udzial_max' => rynek_liczba($w['udzial_max'] ?? null, 0.05, 1, 'Limit jednej firmy') ?? 0.5];
}

function ktr_zmien(array $u, array $w): void
{
    $powod = gosp_powod();
    $id = (int) ($w['id'] ?? 0);
    $powiadom = gosp_transakcja(function () use ($u, $w, $id, $powod) {
        $db = polaczenie_bazy();
        $K = ktr_wczytaj('id = ?', [$id], true);
        $k = $K[$id] ?? blad('Nie ma takiego kontraktu.', 404);
        if ($k['status'] !== 'otwarty') blad('Ten kontrakt jest już zakończony.', 409);
        $t = czas_teraz();
        $przed = array_intersect_key($k, ['premia' => 1, 'na_koniec' => 1, 'udzial_max' => 1, 'etap' => 1, 'sztuka' => 1, 'status' => 1]);
        $zasady = ktr_zasady($w + $przed);
        $K[$id] = $zasady + $K[$id];
        $po = $zasady;
        $db->prepare('UPDATE gosp_kontrakty SET premia = ?, na_koniec = ?, udzial_max = ? WHERE id = ?')->execute([...array_values($zasady), $id]);
        foreach (['typ' => 120, 'nazwy' => 2000, 'opis' => 1000] as $pole => $n) {
            if (!is_string($w[$pole] ?? null)) continue;
            $v = mb_substr(trim(str_replace("\r", '', $w[$pole])), 0, $n);
            if ($v === $k[$pole]) continue;
            if ($pole === 'typ' && mb_strlen($v) < 3) blad('Podaj typ okrętu.');
            $db->prepare("UPDATE gosp_kontrakty SET {$pole} = ? WHERE id = ?")->execute([$v, $id]);
            $przed[$pole] = $k[$pole];
            $K[$id][$pole] = $po[$pole] = $v;
            if ($pole !== 'opis') ktr_dok($K[$id]);
        }
        $dni = rynek_liczba($w['dni_dodaj'] ?? null, -3680, 3680, 'Zmiana terminu');
        if ($dni) {
            $e = &$K[$id]['etapy'][$k['etap']];
            $e['do_s'] = max($e['od_s'] + 3600, $e['do_s'] + (int) round($dni * 86400));
            $db->prepare('UPDATE gosp_kontrakty_etapy SET do_s = ? WHERE kontrakt_id = ? AND sztuka = ? AND etap = ?')->execute([$e['do_s'], $id, $k['sztuka'], $k['etap']]);
            unset($e);
            $po['dni_dodaj'] = $dni;
        }
        foreach (is_array($w['ilosci'] ?? null) ? $w['ilosci'] : [] as $pid => $ilosc) {
            $p = $K[$id]['pozycje'][(int) $pid] ?? null;
            if (!$p || $p['etap'] < $k['etap']) continue;
            $ilosc = rynek_liczba($ilosc, 1, 1e11, 'Ilość');
            if ($ilosc === null || abs($ilosc - $p['ilosc_t']) < 0.05) continue;
            $ilosc = round(max($ilosc, $p['dost_t']), 1);
            $db->prepare('UPDATE gosp_kontrakty_pozycje SET ilosc_t = ? WHERE id = ?')->execute([$ilosc, (int) $pid]);
            $po['ilosci'][$p['towar']] = [$p['ilosc_t'], $ilosc];
            $K[$id]['pozycje'][(int) $pid]['ilosc_t'] = $ilosc;
        }
        $przelewy = $powiadom = [];
        if (!empty($w['zamknij'])) {
            // Imperium zrywa umowę: premia za dostawy z trwającego etapu należy się firmom, jeśli termin jeszcze nie minął.
            $e = $k['etapy'][$k['etap']];
            $wTerminie = $e['do_s'] === null || $t <= $e['do_s'];
            foreach (ktr_premie($K[$id], $wTerminie, $e['nazwa'], $przelewy) as $fid => $kr) {
                $powiadom[] = [(string) $fid, 'Kontrakt Imperialny zamknięty', ktr_okret($k, $k['sztuka']) . ": Imperium zamknęło kontrakt. Premia za bieżący etap: " . number_format($kr, 0, ',', ' ') . ' kr. Twoje statki sprzedają teraz ładunek na rynku.'];
            }
            $K[$id]['status'] = $po['status'] = 'zamkniety';
            $db->prepare("UPDATE gosp_kontrakty SET status = 'zamkniety', koniec_s = ? WHERE id = ?")->execute([$t, $id]);
            ktr_dok($K[$id]);
        } else [$przelewy, $powiadom] = ktr_zapisz($K, $t); // zmniejszona ilość może od razu zamknąć etap
        ktr_wyplac($przelewy);
        gosp_mg_zapisz($u, 'mg_kontrakt_zmien', 'kontrakt', (string) $id, $powod, $przed, $po);
        return $powiadom;
    });
    foreach ($powiadom as [$fid, $tytul, $tresc]) ttd_powiadom_firme($fid, 'ttd', $tytul, $tresc);
}

// ---------- automat: ISD za nadwyżkę durastali ----------

function ktr_auto(bool $blokuj = false): ?array
{
    if (!tabela_sql_dostepna('gosp_zlomowanie')) return null;
    $r = polaczenie_bazy()->query('SELECT * FROM gosp_kontrakty_auto WHERE id = 1' . ($blokuj ? ' FOR UPDATE' : ''))->fetch(PDO::FETCH_ASSOC);
    return $r ? ['wlaczone' => (bool) $r['wlaczone'], 'prog' => (float) $r['prog'], 'rownolegle' => (int) $r['rownolegle'], 'planety' => array_values(array_filter(array_map('trim', explode(',', (string) $r['planety'])))),
        'dni' => (float) $r['dni'], 'premia' => (float) $r['premia'], 'na_koniec' => (float) $r['na_koniec'], 'udzial_max' => (float) $r['udzial_max']] : null;
}

// Zapas durastali w stoczniach automatu: [[planeta, zapas_t, spadek (marże)], ...], najpierw największa nadwyżka.
// Planeta, która sama robi więcej durastali, niż zużywa, nie ma czego zamawiać, więc się nie liczy.
function ktr_nadwyzki(array $planety, int $t): array
{
    if (!$planety) return [];
    $q = polaczenie_bazy()->prepare('SELECT planeta, zapas_t, czas_s FROM ttd_zapasy WHERE towar = ? AND zapas_t > 0 AND planeta IN (' . implode(',', array_fill(0, count($planety), '?')) . ')');
    $q->execute([KTR_METAL, ...$planety]);
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $zapas = (float) $r['zapas_t'] * 0.5 ** (max(0, $t - (int) $r['czas_s']) / TTD_ZAPAS_POLOKRES_S);
        $x = ttd_rynek((string) $r['planeta'], KTR_METAL, $t);
        if ($x['prod'] <= $x['zuz']) $w[] = ['planeta' => (string) $r['planeta'], 'zapas_t' => round($zapas), 'spadek' => round(0.5 * $zapas / max(0.01, $x['glebia']), 2)];
    }
    usort($w, fn($a, $b) => $b['spadek'] <=> $a['spadek']);
    return $w;
}

// Krok Imperium po rozliczeniu kursów (ttd_rozlicz), we własnych transakcjach.
function ktr_krok(): void
{
    if (polaczenie_bazy()->inTransaction() || !ttd_kol_kontrakt()) return;
    gosp_wymagaj('gosp_rdzen');
    gosp_wymagaj('rynek');
    $t = czas_teraz();
    ktr_zlom_krok($t);
    $u = ktr_auto();
    if (!$u || !$u['wlaczone']) return;
    // Tanie sprawdzenie bez blokad; zwykle nadwyżki nie ma i na tym koniec.
    if (!array_filter(ktr_nadwyzki($u['planety'], $t), fn($x) => $x['spadek'] >= $u['prog'])) return;
    $nowe = gosp_transakcja(fn() => ktr_auto_zlec($t));
    if (zegar_tempo(zegar_swiata()) > 600) return; // przy szybkim tempie nowy okręt co chwilę: bez powiadomień, widać go na liście
    foreach ($nowe as [$planeta, $okret]) ktr_oglos($planeta, 'Kontrakt Imperialny: ' . $okret, "Stocznia na {$planeta} zaczyna budowę i szuka przewoźników. Szczegóły: mapa, Transport, zakładka Kontrakty.");
}

// Nowe kontrakty automatu: [[planeta, okręt], ...]. Blokada wiersza zasad, żeby dwa żądania nie zleciły tego samego.
function ktr_auto_zlec(int $t): array
{
    $db = polaczenie_bazy();
    $u = ktr_auto(true);
    if (!$u || !$u['wlaczone']) return [];
    $otwarte = $db->query("SELECT planeta FROM gosp_kontrakty WHERE status = 'otwarty' FOR UPDATE")->fetchAll(PDO::FETCH_COLUMN);
    $q = $db->prepare("SELECT planeta FROM gosp_kontrakty WHERE status = 'zamkniety' AND koniec_s > ?");
    $q->execute([$t - KTR_PRZERWA_S]);
    $pomin = array_flip(array_map('mb_strtolower', [...$otwarte, ...$q->fetchAll(PDO::FETCH_COLUMN)]));
    $miejsca = $u['rownolegle'] - count($otwarte);
    $w = [];
    foreach (ktr_nadwyzki($u['planety'], $t) as $n) {
        if ($miejsca <= 0 || $n['spadek'] < $u['prog']) break;
        $p = rynek_planeta_mapy($n['planeta']);
        if (!$p || isset($pomin[mb_strtolower($n['planeta'])]) || !publ_jawna($p['nazwa'])) continue;
        // Flota graczy dzieli się na tyle budów, ile może trwać naraz.
        $x = ktr_propozycja($p['nazwa'], $u['dni'], $t, KTR_UDZIAL_FLOTY / max(1, $u['rownolegle']));
        if ($x['przewozy']['doba_t'] < 1 || !$x['etapy']) return $w; // gracze nie mają jeszcze czym wozić
        $etapy = array_map(fn($e) => [$e['nazwa'], max(0.5, $e['dni']), array_map(fn($z) => [$z['towar'], (int) $z['lekkie'], $z['ilosc_t']], $e['pozycje'])], $x['etapy']);
        $dok = null;
        foreach (ktr_doki() as $d) if ($d['planeta'] === $p['nazwa'] && preg_match('/ISD|Imperial|Kontrakt:/u', $d['opis'])) { $dok = $d['id']; break; }
        $id = ktr_zaloz($p, KTR_ISD, ktr_wolna_nazwa(), 'Imperium wykupiło durastal na kadłub nowego okrętu i szuka przewoźników do reszty materiałów.', $dok, 1, $u, $etapy, '', $t);
        $K = ktr_wczytaj('id = ?', [$id], true);
        // Imperium zabiera nadwyżkę z rynku na kadłub (najwyżej połowę potrzeb), więc cena od razu wraca w górę.
        foreach ($K[$id]['pozycje'] as $pid => $poz) {
            if ($poz['towar'] !== KTR_METAL || $poz['etap'] !== 1 || $poz['lekkie']) continue;
            $ile = round(min($n['zapas_t'], $poz['ilosc_t'] / 2), 1);
            if ($ile < 0.1) continue;
            ttd_zapas_zmien($p['nazwa'], KTR_METAL, -$ile, $t);
            $db->prepare('UPDATE gosp_kontrakty_pozycje SET dostarczono_t = ? WHERE id = ?')->execute([$ile, $pid]);
            $K[$id]['pozycje'][$pid]['dost_t'] = $ile;
        }
        ktr_zapisz($K, $t); // postęp po wykupie
        ktr_dok($K[$id]);
        $w[] = [$p['nazwa'], ktr_okret($K[$id], 1)];
        $miejsca--;
    }
    return $w;
}

// Nazwa z listy, której żaden kontrakt jeszcze nie użył; po wyczerpaniu listy z numerem.
function ktr_wolna_nazwa(): string
{
    $uzyte = [];
    foreach (polaczenie_bazy()->query('SELECT nazwy FROM gosp_kontrakty')->fetchAll(PDO::FETCH_COLUMN) as $n) foreach (explode("\n", (string) $n) as $x) $uzyte[mb_strtolower(trim($x))] = true;
    for ($nr = 1; ; $nr++) foreach (KTR_NAZWY as $n) {
        $n .= $nr > 1 ? " {$nr}" : '';
        if (!isset($uzyte[mb_strtolower($n)])) return $n;
    }
}

// Automat i złomowanie dla panelu MG; bez SQL 103: auto = null.
function ktr_auto_stan(int $t): array
{
    $u = ktr_auto();
    return $u === null ? ['auto' => null] : ['auto' => $u + ['nadwyzki' => ktr_nadwyzki($u['planety'], $t), 'przerwa_dni' => intdiv(KTR_PRZERWA_S, 86400)],
        'zlom' => ['czeka' => ktr_venatory(), 'zlom_t' => KTR_ZLOM_T, 'planety' => ktr_zlomowiska(), 'lista' => ktr_zlom_lista('1 = 1', $t)]];
}

function ktr_auto_zapisz(array $u, array $w): void
{
    $powod = gosp_powod();
    $planety = array_values(array_intersect(array_keys(TTD_POCHYLNIE), is_array($w['planety'] ?? null) ? $w['planety'] : []));
    if (!empty($w['wlaczone']) && !$planety) blad('Wybierz co najmniej jedną stocznię.');
    gosp_transakcja(function () use ($u, $w, $powod, $planety) {
        $przed = ktr_auto(true) ?? blad('Brak zasad automatu: zaimportuj plik 103_kontrakty_automat.sql.', 503);
        $po = ['wlaczone' => !empty($w['wlaczone']), 'prog' => rynek_liczba($w['prog'] ?? null, 0.05, 5, 'Nadwyżka') ?? $przed['prog'],
            'rownolegle' => (int) (rynek_liczba($w['rownolegle'] ?? null, 1, 12, 'Kontrakty naraz') ?? $przed['rownolegle']),
            'planety' => $planety, 'dni' => rynek_liczba($w['dni'] ?? null, 2, 3680, 'Czas budowy') ?? $przed['dni']] + ktr_zasady($w + $przed);
        polaczenie_bazy()->prepare('UPDATE gosp_kontrakty_auto SET wlaczone = ?, prog = ?, rownolegle = ?, planety = ?, dni = ?, premia = ?, na_koniec = ?, udzial_max = ? WHERE id = 1')
            ->execute([(int) $po['wlaczone'], $po['prog'], $po['rownolegle'], implode(',', $planety), $po['dni'], $po['premia'], $po['na_koniec'], $po['udzial_max']]);
        gosp_mg_zapisz($u, 'mg_kontrakt_auto', 'kontrakt', 'auto', $powod, $przed, $po);
    });
}

// ---------- złomowanie Venatorów ----------

// Ile Venatorów czeka na złomowanie: jeden za każdego zleconego ISD (w zamkniętej serii liczą się tylko zaczęte okręty).
function ktr_venatory(): int
{
    $db = polaczenie_bazy();
    $isd = (int) $db->query("SELECT COALESCE(SUM(IF(status = 'zamkniety', sztuka, seria)), 0) FROM gosp_kontrakty WHERE typ LIKE '%Imperial%' OR typ LIKE '%ISD%'")->fetchColumn();
    return max(0, $isd - (int) $db->query('SELECT COALESCE(SUM(sztuk), 0) FROM gosp_zlomowanie')->fetchColumn());
}

// Złom z trwających rozbiórek na rynek, nie częściej niż co okno gospodarki.
function ktr_zlom_krok(int $t): void
{
    $db = polaczenie_bazy();
    $q = $db->prepare("SELECT 1 FROM gosp_zlomowanie WHERE status = 'trwa' AND (wydano_do_s <= ? OR do_s <= ?) LIMIT 1");
    $q->execute([$t - gosp_okno_s(), $t]);
    if (!$q->fetchColumn()) return;
    gosp_transakcja(function () use ($db, $t) {
        foreach ($db->query("SELECT * FROM gosp_zlomowanie WHERE status = 'trwa' ORDER BY id FOR UPDATE")->fetchAll(PDO::FETCH_ASSOC) as $r) ktr_zlom_wydaj($r, $t);
    });
}

// Dopływ jest równy, a zapas wygasa w trakcie jak każdy inny, więc rzadkie i częste zapisy dają ten sam wynik.
function ktr_zlom_wydaj(array $r, int $t): void
{
    $do = min($t, (int) $r['do_s']);
    $dt = $do - (int) $r['wydano_do_s'];
    if ($dt > 0) {
        $tau = TTD_ZAPAS_POLOKRES_S / M_LN2;
        $naSekunde = (float) $r['zlom_t'] / max(1, (int) $r['do_s'] - (int) $r['od_s']);
        ttd_zapas_zmien((string) $r['planeta'], KTR_ZLOM, $naSekunde * $tau * (1 - exp(-$dt / $tau)), $do);
    }
    polaczenie_bazy()->prepare('UPDATE gosp_zlomowanie SET wydano_do_s = ?, status = ? WHERE id = ?')
        ->execute([max($do, (int) $r['wydano_do_s']), $t >= (int) $r['do_s'] ? 'koniec' : 'trwa', (int) $r['id']]);
}

// Planety, na których gracz może kupić złom (tylko tam rozbiórka coś zmienia), od największych złomowisk.
function ktr_zlomowiska(): array
{
    $q = polaczenie_bazy()->prepare('SELECT planeta FROM gosp_rynek WHERE towar = ? AND obieg = ? AND produkcja_t_doba > 0 ORDER BY produkcja_t_doba DESC');
    $q->execute([KTR_ZLOM, TTD_OBIEG]);
    return array_values(array_filter(array_map('strval', $q->fetchAll(PDO::FETCH_COLUMN)), fn($p) => publ_jawna($p)));
}

function ktr_zlom_lista(string $gdzie, int $t): array
{
    if (!tabela_sql_dostepna('gosp_zlomowanie')) return [];
    return array_map(function ($r) use ($t) {
        $x = ttd_rynek((string) $r['planeta'], KTR_ZLOM, $t);
        return ['id' => (int) $r['id'], 'planeta' => (string) $r['planeta'], 'sztuk' => (int) $r['sztuk'], 'zlom_t' => (float) $r['zlom_t'], 'od_s' => (int) $r['od_s'], 'do_s' => (int) $r['do_s'], 'status' => (string) $r['status'],
            'postep' => (int) floor(100 * ((int) $r['wydano_do_s'] - (int) $r['od_s']) / max(1, (int) $r['do_s'] - (int) $r['od_s'])),
            'cena' => ttd_cena($x, ttd_zapas((string) $r['planeta'], KTR_ZLOM, $t)), 'cena_pelna' => ttd_cena($x, 0.0)];
    }, polaczenie_bazy()->query("SELECT * FROM gosp_zlomowanie WHERE {$gdzie} ORDER BY id DESC LIMIT 20")->fetchAll(PDO::FETCH_ASSOC));
}

function ktr_zlomuj(array $u, array $w): void
{
    $powod = gosp_powod();
    $planeta = is_scalar($w['planeta'] ?? null) ? (string) $w['planeta'] : '';
    if (!in_array($planeta, ktr_zlomowiska(), true)) blad('Na tej planecie nie handluje się złomem.');
    $sztuk = (int) (rynek_liczba($w['sztuk'] ?? null, 1, 1000, 'Liczba Venatorów') ?? 1);
    $zlom = (rynek_liczba($w['zlom_t'] ?? null, 1000, 1e9, 'Złom z jednego Venatora') ?? KTR_ZLOM_T) * $sztuk;
    $dni = rynek_liczba($w['dni'] ?? null, 1, 3680, 'Czas rozbiórki') ?? 30.0;
    gosp_transakcja(function () use ($u, $powod, $planeta, $sztuk, $zlom, $dni) {
        ktr_auto(true); // blokada: dwa zlecenia naraz nie przekroczą liczby Venatorów
        $czeka = ktr_venatory();
        if ($sztuk > $czeka) blad($czeka ? "Na złomowanie czeka tylko {$czeka}." : 'Żaden Venator nie czeka na złomowanie. Następny przyjdzie z nowym zleceniem na ISD.', 409);
        $t = czas_teraz();
        $db = polaczenie_bazy();
        $db->prepare('INSERT INTO gosp_zlomowanie (planeta, sztuk, zlom_t, od_s, do_s, wydano_do_s, mg_id) VALUES (?,?,?,?,?,?,?)')
            ->execute([$planeta, $sztuk, round($zlom, 1), $t, $t + (int) round($dni * 86400), $t, (string) $u['id']]);
        gosp_mg_zapisz($u, 'mg_kontrakt_zlomuj', 'zlomowanie', (string) $db->lastInsertId(), $powod, null, ['planeta' => $planeta, 'sztuk' => $sztuk, 'zlom_t' => $zlom, 'dni' => $dni]);
    });
    ktr_oglos($planeta, 'Imperium złomuje Venatory', "Rozbiórka na {$planeta} (Venatory: {$sztuk}). Na rynku przybywa złomu przemysłowego, więc tanieje.");
}

// Przerwanie: złom do tej chwili zostaje na rynku, reszta kadłuba przepada. Venator nie wraca na listę czekających.
function ktr_zlom_stop(array $u, array $w): void
{
    $powod = gosp_powod();
    gosp_transakcja(function () use ($u, $w, $powod) {
        $db = polaczenie_bazy();
        $q = $db->prepare("SELECT * FROM gosp_zlomowanie WHERE id = ? AND status = 'trwa' FOR UPDATE");
        $q->execute([(int) ($w['id'] ?? 0)]);
        $r = $q->fetch(PDO::FETCH_ASSOC) ?: blad('Ta rozbiórka już się skończyła.', 409);
        ktr_zlom_wydaj($r, czas_teraz());
        $db->prepare("UPDATE gosp_zlomowanie SET status = 'przerwane' WHERE id = ?")->execute([(int) $r['id']]);
        gosp_mg_zapisz($u, 'mg_kontrakt_zlom_stop', 'zlomowanie', (string) $r['id'], $powod, ['status' => 'trwa'], ['status' => 'przerwane']);
    });
}

// ---------- akcje ----------

function obsluz_kontrakty(string $akcja, bool $post): void
{
    $u = str_starts_with($akcja, 'mg_') ? wymagaj_mg() : wymagaj_logowania();
    if ($post !== in_array($akcja, ['mg_kontrakt_nowy', 'mg_kontrakt_zmien', 'mg_kontrakt_auto', 'mg_kontrakt_zlomuj', 'mg_kontrakt_zlom_stop'], true)) blad('Zła metoda.', 405);
    gosp_wymagaj('gosp_rdzen');
    gosp_wymagaj('rynek');
    if (!ttd_kol_kontrakt()) {
        $powod = ($u['rola'] ?? '') === 'mg' ? 'Kontrakty jeszcze nie ruszyły: zaimportuj plik 102_kontrakty_imperialne.sql.' : 'Biuro Kontraktów Imperialnych jest jeszcze zamknięte (kod 102).';
        if (in_array($akcja, ['kontrakty', 'mg_kontrakty'], true)) odpowiedz(['gotowe' => false, 'powod' => $powod, 'kontrakty' => []]);
        blad($powod, 503);
    }
    if (in_array($akcja, ['mg_kontrakt_auto', 'mg_kontrakt_zlomuj', 'mg_kontrakt_zlom_stop'], true) && !tabela_sql_dostepna('gosp_zlomowanie')) blad('MG musi zaimportować plik 103_kontrakty_automat.sql.', 503);
    $w = $post ? wejscie() : $_GET;
    if ($post) ttd_rozlicz(); else ttd_rozlicz_odczyt();
    $t = czas_teraz();

    switch ($akcja) {

        case 'kontrakty':
            $K = array_filter(ktr_wczytaj() + ktr_wczytaj("status = 'ukonczony' AND koniec_s >= ?", [$t - 90 * 86400]), fn($k) => mapa_planeta_widoczna($k['planeta_id'], $u));
            odpowiedz(['gotowe' => true, 'lekki_t' => KTR_LEKKI_T, 'kontrakty' => ktr_lista($K, ttd_moje_firmy($u), $t), 'zlomowanie' => ktr_zlom_lista("status = 'trwa'", $t)]);

        case 'mg_kontrakty':
            $towary = [];
            foreach (rynek_towary() as $kod => $x) $towary[] = ['kod' => $kod, 'nazwa' => $x['nazwa']];
            usort($towary, fn($a, $b) => strcmp($a['nazwa'], $b['nazwa']));
            $ids = array_map('intval', polaczenie_bazy()->query('SELECT id FROM gosp_kontrakty ORDER BY (status = \'otwarty\') DESC, id DESC LIMIT 30')->fetchAll(PDO::FETCH_COLUMN));
            odpowiedz(['gotowe' => true, 'lekki_t' => KTR_LEKKI_T, 'kontrakty' => $ids ? ktr_lista(ktr_wczytaj('id IN (' . implode(',', $ids) . ')'), [], $t) : [], 'nasycone' => ktr_nasycone($t),
                'stocznie' => array_keys(TTD_POCHYLNIE), 'doki' => ktr_doki(), 'towary' => $towary] + ktr_auto_stan($t));

        case 'mg_kontrakt_wylicz':
        case 'mg_kontrakt_towar':
            $p = rynek_planeta_mapy(is_scalar($w['planeta'] ?? null) ? trim((string) $w['planeta']) : '') ?? blad('Nie ma takiej planety.', 404);
            if ($akcja === 'mg_kontrakt_wylicz') odpowiedz(['planeta' => $p['nazwa']] + ktr_propozycja($p['nazwa'], rynek_liczba($w['dni'] ?? null, 2, 3680, 'Czas budowy') ?? 60.0, $t));
            $towar = is_scalar($w['towar'] ?? null) ? (string) $w['towar'] : '';
            if (!isset(rynek_towary()[$towar])) blad('Nie ma takiego towaru.', 404);
            odpowiedz(ktr_towar($p['nazwa'], $towar, $t));

        case 'mg_kontrakt_nowy':
            odpowiedz(['ok' => true, 'id' => ktr_nowy($u, $w)]);

        case 'mg_kontrakt_zmien':
            ktr_zmien($u, $w);
            odpowiedz(['ok' => true]);

        case 'mg_kontrakt_auto':
            ktr_auto_zapisz($u, $w);
            odpowiedz(['ok' => true]);

        case 'mg_kontrakt_zlomuj':
            ktr_zlomuj($u, $w);
            odpowiedz(['ok' => true]);

        case 'mg_kontrakt_zlom_stop':
            ktr_zlom_stop($u, $w);
            odpowiedz(['ok' => true]);
    }
    blad('Nieznana akcja kontraktów.', 404);
}
