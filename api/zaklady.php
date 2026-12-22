<?php
// ECONOMY 2.0 — ZAKŁADY GRACZY: oferta NPC, zakup, sterowanie, magazyn, odkup (etap E5). Silnik: api/zaklady_silnik.php.
// Projekt: docs/economy2/02_obiekty_towary.md (rozdz. 4 i 9–10); różnice w kodzie: 05_architektura_wdrozenie.md, 36.5.
//
// Oferta NPC nie ma wierszy w bazie: obiekty planety wynikają z jej produkcji (gosp_rynek) i z ziarna, więc każdy widzi te same.
// Wiersz powstaje przy zakupie. Obiekty prowadzi się przez firmę (założenie do pytania O2): kupuje i steruje właściciel albo menedżer.
//
// Akcje gracza:
//   zaklady          GET   moje firmy, środki i zakłady; przed importem SQL: {gotowe: false, powod}; przed otwarciem księgi pole blokada
//   zaklad_oferty    GET   ?planeta= [&towar=] oferty na planecie | ?towar= najtańsze oferty w galaktyce
//   zaklad           GET   ?id= karta zakładu: magazyn, wyniki, prognoza, cena odkupu
//   zaklad_kup       POST  {klucz, firma, cena_max, nonce}
//   zaklad_ustaw     POST  {id, moc?, auto_sprzedaz?, auto_npc?, auto_zakup?, zakup_npc?, cena_min?, nazwa?}
//   zaklad_handel    POST  {id, towar, ilosc, nonce}: > 0 sprzedaje z magazynu, < 0 dokupuje surowiec
//   zaklad_sprzedaj  POST  {id, nonce}: odkup przez NPC; wyczerpana kopalnia: porzucenie bez zapłaty
//   zaklad_kolejka   POST  {id, lista: [{receptura, ilosc}]}: cała kolejka naraz; ilosc pusta = bez końca, pusta lista = receptura własna
//   zaklad_ulepsz    POST  {id, co: 'poziom' albo kod ulepszenia, cena_max, nonce}
//   zaklad_budowa    GET   ?planeta= co można tu zbudować od zera i za ile (zakład typowej wielkości)
//   zaklad_buduj     POST  {planeta, towar, wielkosc, firma, cena_max, nonce}
//   zaklad_budowa_anuluj   POST {id}: tylko przed zebraniem materiałów, zwrot 80% gotówki
// Akcje MG:
//   mg_zaklady               GET  wszystkie zakłady graczy, długi, energia planet
//   mg_zaklad_zapisz         POST {id, moc_limit, poziom, jakosc, zasob_t, nazwa, firma, powod}
//   mg_zaklad_energia        POST {planeta, zapas_dob, moc_mnoznik, powod}
//   mg_windykacja_odrocz     POST {firma, dni, powod}
//   mg_zaleglosc_umorz       POST {firma, powod}
//   mg_kredyt_limit          POST {firma, limit, powod}
//   mg_technologia           POST {firma, kod, nadaj, powod}

declare(strict_types=1);

gosp_wymagaj('gosp_rdzen');
gosp_wymagaj('rynek');
gosp_wymagaj('gosp_wydarzenia');
gosp_wymagaj('zaklady_silnik');

const ZAK_IMIONA = ['Arkon', 'Belsar', 'Cyndra', 'Dorvin', 'Estrin', 'Falkor', 'Gantir', 'Hesk', 'Irvos', 'Jorra', 'Kelmar', 'Lurin', 'Mordek', 'Narrit', 'Orsk', 'Pelion',
    'Quorra', 'Rathis', 'Sorrin', 'Tarvek', 'Ulgar', 'Vexis', 'Wrenn', 'Xandor', 'Yavik', 'Zoltar'];

// Dlaczego zakładów jeszcze nie ma. Null: wszystko gotowe.
function zaklady_brak(): ?string
{
    if (!zaklady_dostepne() || !rynek_dostepny()) return 'Handel zakładami jeszcze nie ruszył (kod 091, 092).';
    return null;
}

// Bez otwartej księgi oferty widać, ale nie ma czym płacić. Null: można handlować.
function zaklady_blokada(): ?string
{
    return bank_ksiega() ? null : 'Bank Galaktyczny nie otworzył jeszcze ksiąg, więc na razie można tylko oglądać oferty.';
}

function zaklady_wymagaj(): void
{
    if ($p = zaklady_brak()) blad($p, 503);
    if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($p = zaklady_blokada())) blad($p, 503);
}

// ---------- oferta NPC ----------

// Liczba o rozkładzie normalnym z ziarna.
function zak_normalna(string $klucz): float
{
    $a = (ttd_los($klucz, 'a', 1000000) + 1) / 1000001;
    $b = ttd_los($klucz, 'b', 1000000) / 1000000;
    return sqrt(-2 * log($a)) * cos(2 * M_PI * $b);
}

// Miejsca planety dla jednego towaru: [['klucz', 'wielkosc', 'udzial', 'jakosc', 'lata', 'nazwa'], …]. Czysta funkcja danych planety.
function zak_miejsca(int $pid, string $towar, float $pula): array
{
    $s = zak_slowniki();
    $w = $s['wylanianie'][$towar] ?? null;
    if (!$w || $pula <= 0) return [];
    $n = (int) max(1, min(gosp_oplata('zaklady_na_liscie', 24), round($pula / $w['typowa_doba'])));
    $lista = [];
    for ($i = 1; $i <= $n; $i++) {
        $k = "{$pid}:{$towar}:{$i}";
        $w0 = min($w['typowa_doba'] * exp(0.8 * zak_normalna($k) - 0.32), $pula * min(0.25, 1.5 / $n)); // nikt nie ma więcej niż ćwierć planety
        $lista[$i] = ['miejsce' => $i, 'towar' => $towar, 'profil' => $w['profil'], 'receptura' => $w['receptura'], 'wielkosc' => round($w0 / $w['typowa_doba'], 4), 'udzial' => $w0 / $pula];
    }
    return $lista;
}

// Cechy z ziarna pokolenia: nazwa, jakość, złoże na 3–15 lat.
function zak_cechy(array $m, int $pid, int $pokolenie): array
{
    $k = "{$pid}:{$m['towar']}:{$m['miejsce']}:{$pokolenie}";
    $p = zak_slowniki()['profile'][$m['profil']];
    $m += ['klucz' => $k, 'poziom' => 1, 'jakosc' => round(0.7 + ttd_los($k, 'jakosc', 61) / 100, 2), 'zasob0_t' => null, 'zasob_t' => null, 'ulepszenia' => [],
        'nazwa' => $p['nazwa_obiektu'] . ' ' . ZAK_IMIONA[ttd_los($k, 'imie', count(ZAK_IMIONA))] . '-' . (10 + ttd_los($k, 'nr', 90))];
    if ($p['wydobycie']) {
        $m['zasob0_t'] = $m['zasob_t'] = round(zak_parametry($m)['dobowa'] / $m['jakosc'] * ZAK_ROK_DOB * (3 + ttd_los($k, 'lata', 1201) / 100));
    }
    return $m;
}

// Pule planety: [towar => produkcja t/dobę], z elektrowniami ('energia' => MW).
function zak_pule(string $planeta): array
{
    $w = [];
    $q = polaczenie_bazy()->prepare('SELECT towar, produkcja_t_doba FROM gosp_rynek WHERE planeta = ? AND obieg = ? AND produkcja_t_doba > 0');
    $q->execute([$planeta, TTD_OBIEG]);
    foreach ($q->fetchAll(PDO::FETCH_KEY_PAIR) as $towar => $t) if (isset(zak_slowniki()['wylanianie'][$towar])) $w[(string) $towar] = (float) $t;
    if ($w || rynek_towary_planety($planeta)) $w['energia'] = zak_energia_stala($planeta)['moc'];
    return $w;
}

// Dochód obiektu na dobę przy pełnej mocy i dzisiejszych średnich cenach.
function zak_dochod(array $z, string $planeta, int $t): array
{
    static $ceny = [];
    $cena = function (string $towar) use (&$ceny, $planeta, $t): array {
        return $ceny["{$planeta}|{$towar}"] ??= rynek_kwotuj($planeta, $towar, 0.0, $t);
    };
    $par = zak_parametry($z);
    $zbyt = gosp_oplata('zaklad_zbyt', 0.85);
    $surowce = 0.0;
    if ($z['profil'] === 'elektrownia') {
        $mwh = $par['dobowa'] * 24;
        $sprzedaz = $mwh * gosp_oplata('energia_taryfa', 37.5);
        $surowce = $mwh * ZAK_PALIWO_T_MWH * $cena(ZAK_PALIWO)['ref'];
        $zbyt = 1.0;
        $chlonnosc = null;
    } else {
        $c = $cena($z['towar']);
        $sprzedaz = $par['dobowa'] * $c['ref'];
        $chlonnosc = $c['chlonnosc_t_doba'];
        if ($par['wydobycie']) $surowce = $par['dobowa'] * gosp_oplata('r_wyd', 0.5) * (rynek_towary()[$z['towar']]['cena'] ?? 0);
        else {
            $r = zak_slowniki()['receptury'][$z['receptura']];
            foreach ($r['we'] as $tw => $na) $surowce += $par['dobowa'] * $na * $par['strata'] * $cena($tw)['cena_zakupu'];
            foreach ($r['wy'] as $tw => $na) $sprzedaz += $par['dobowa'] * $na * $cena($tw)['cena_sprzedazy'];
        }
    }
    $stale = array_sum(zak_koszt_doby($par, $planeta, 1.0));
    return ['dobowa' => round($par['dobowa'], 1), 'sprzedaz' => $sprzedaz, 'surowce' => $surowce, 'stale' => $stale, 'dochod' => $sprzedaz - $surowce - $stale,
        'do_ceny' => ($sprzedaz - $surowce) * $zbyt - $stale, 'chlonnosc' => $chlonnosc];
}

// Oferta w cenach z chwili $t. Cena: 120 dób dochodu, najmniej koszt budowy (część 4, 6.5).
function zak_wycen(array $z, string $planeta, int $t): array
{
    $d = zak_dochod($z, $planeta, $t);
    $p = zak_slowniki()['profile'][$z['profil']];
    $n = gosp_oplata('obiekt_zwrot_dob', 120);
    $pelna = max($p['budowa_kr'] * $z['wielkosc'], $n * $d['do_ceny']);
    $cena = $pelna;
    $dni = null;
    if ($z['zasob0_t'] > 0) {
        $dni = zak_dni_do_konca($z['zasob_t'], $z['zasob0_t'], $d['dobowa']);
        $cena = $pelna * min(1.0, $dni / $n); // kopalnia po poprzednim właścicielu z małą resztą złoża
    }
    $zaokr = fn(float $x) => (int) (ceil($x / 1000) * 1000);
    return ['cena' => $zaokr($cena), 'cena_pelna' => $zaokr($pelna), 'dni_zloza' => $dni === null ? null : (int) round($dni)]
        + array_map(fn($x) => is_float($x) ? round($x, 1) : $x, array_diff_key($d, ['do_ceny' => 1]));
}

// Stan miejsc planety dla towaru: oferta NPC, obiekt gracza albo poszukiwanie nowego złoża.
function zak_lista(array $p, string $towar, float $pula, int $t, array $wiersze): array
{
    $w = [];
    foreach (zak_miejsca((int) $p['id'], $towar, $pula) as $i => $m) {
        $r = $wiersze["{$p['id']}:{$towar}:{$i}"] ?? null; // najnowsze pokolenie
        $pokolenie = $r ? (int) explode(':', $r['klucz'])[3] : 1;
        if ($r && in_array($r['status'], ['wyczerpany', 'porzucony'], true)) {
            if ($r['udzial_do_s'] === null || $r['udzial_do_s'] > $t) { $w[] = ['stan' => 'poszukiwania'] + $m; continue; }
            $r = null;
            $pokolenie++;
        }
        if ($r && $r['firma_id'] !== null) { $w[] = ['stan' => 'zajete', 'firma_id' => $r['firma_id'], 'nazwa' => $r['nazwa']] + $m; continue; }
        $w[] = ['stan' => 'oferta'] + ($r ? ['nazwa' => $r['nazwa'], 'klucz' => $r['klucz'], 'poziom' => $r['poziom'], 'jakosc' => $r['jakosc'], 'zasob_t' => $r['zasob_t'], 'zasob0_t' => $r['zasob0_t'], 'id' => $r['id'],
            'receptura' => $r['receptura'], 'ulepszenia' => $r['ulepszenia']] : []) + zak_cechy($m, (int) $p['id'], $pokolenie);
    }
    return $w;
}

// Najnowsze pokolenie każdego miejsca na planetach: ['pid:towar:miejsce' => wiersz].
function zak_wiersze(array $pid): array
{
    $w = [];
    if (!$pid) return $w;
    foreach (polaczenie_bazy()->query('SELECT * FROM gosp_zaklady WHERE planeta_id IN (' . implode(',', array_map('intval', $pid)) . ") AND klucz NOT LIKE 'b:%' ORDER BY id")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $cz = explode(':', (string) $r['klucz']);
        $w["{$cz[0]}:{$cz[1]}:{$cz[2]}"] = zak_rzutuj($r);
    }
    $npc = [];
    foreach ($w as $r) if ($r['status'] === 'npc') $npc[$r['id']] = $r;
    zak_dodatki($npc); // ulepszenia zostają w zakładzie i liczą się do ceny
    foreach ($w as &$r) if (isset($npc[$r['id']])) $r['ulepszenia'] = $npc[$r['id']]['ulepszenia'];
    unset($r);
    return $w;
}

function zak_nazwa_towaru(string $kod): string
{
    return $kod === 'energia' ? 'prąd' : (rynek_towary()[$kod]['nazwa'] ?? $kod);
}

// Wiersz oferty dla przeglądarki.
function zak_oferta(array $z, string $planeta, int $t, array $firmy): array
{
    $w = ['stan' => $z['stan'], 'planeta' => $planeta, 'towar' => $z['towar'], 'towar_nazwa' => zak_nazwa_towaru($z['towar']), 'profil' => $z['profil'], 'nazwa' => $z['nazwa'] ?? '', 'wielkosc' => $z['wielkosc'], 'udzial' => round($z['udzial'], 4)];
    if ($z['stan'] === 'zajete') return $w + ['firma' => $firmy[$z['firma_id']] ?? 'inna firma'];
    if ($z['stan'] !== 'oferta') return $w;
    $r = $z['receptura'] !== null ? zak_slowniki()['receptury'][$z['receptura']] : null;
    $we = $z['profil'] === 'elektrownia' ? [ZAK_PALIWO => 24 * ZAK_PALIWO_T_MWH] : ($r['we'] ?? []);
    $c = zak_wycen($z, $planeta, $t);
    return $w + ['klucz' => $z['klucz'], 'poziom' => $z['poziom'], 'jakosc' => $z['jakosc'], 'zloze' => $z['zasob0_t'] > 0 ? round($z['zasob_t'] / $z['zasob0_t'], 4) : null] + $c
        + ['surowce_lista' => array_map(fn($k, $na) => ['towar' => $k, 'nazwa' => zak_nazwa_towaru((string) $k), 't_doba' => round($na * $c['dobowa'], 1)], array_keys($we), $we)];
}

// ---------- prawa i transakcje ----------

function zak_moja_firma(array $u, string $fid): array
{
    return ttd_moje_firmy($u)[$fid] ?? blad('Zakładami firmy zarządza jej właściciel albo menedżer.', 403);
}

// Zakład pod blokadą, z magazynem. $mg: bez sprawdzania firmy.
function zak_moj(array $u, int $id, bool $blokuj = true): array
{
    $z = zak_wczytaj('id = ?', [$id], $blokuj)[$id] ?? blad('Nie ma takiego zakładu.', 404);
    if ($z['firma_id'] === null) blad('Ten zakład ma już innego właściciela.', 409);
    zak_moja_firma($u, (string) $z['firma_id']);
    return $z;
}

// Polecenie gracza: najpierw gospodarka dogania zegar (osobno zatwierdzona), potem zmiana pod tą samą blokadą nr 0.
function zak_polecenie(callable $fn): mixed
{
    $wynik = null;
    for ($i = 0; $i < 2; $i++) {
        $w = gosp_rozlicz(czas_teraz(), true);
        if ($w['stan'] === 'zajete') blad('Gospodarkę rozlicza teraz ktoś inny. Spróbuj za chwilę.', 503);
        if (empty($w['zalegle'])) break;
    }
    if (!empty($w['zalegle'])) blad('Gospodarka nadrabia zaległości po przerwie. Spróbuj za chwilę.', 503);
    $w = gosp_rozlicz(czas_teraz(), true, function () use ($fn, &$wynik) { rynek_zapomnij(); $wynik = $fn(czas_teraz()); });
    if ($w['stan'] === 'zajete') blad('Gospodarkę rozlicza teraz ktoś inny. Spróbuj za chwilę.', 503);
    return $wynik;
}

// Udział firm tego samego właściciela w produkcji towaru na planecie.
function zak_udzial_wlasciciela(string $fid, int $pid, string $towar): float
{
    $firmy = wczytaj('firmy', firmy_puste())['firmy'] ?? [];
    $wl = fn(array $f) => array_column(array_filter($f['czlonkowie'] ?? [], fn($c) => ($c['rola'] ?? '') === 'wlasciciel'), 'uid');
    $moi = [];
    foreach ($firmy as $f) if ((string) $f['id'] === $fid) $moi = $wl($f);
    $ids = [$fid];
    foreach ($firmy as $f) if (array_intersect($moi, $wl($f))) $ids[] = (string) $f['id'];
    $ids = array_values(array_unique($ids));
    $q = polaczenie_bazy()->prepare('SELECT COALESCE(SUM(udzial), 0) FROM gosp_zaklady WHERE planeta_id = ? AND towar = ? AND (udzial_do_s IS NULL OR udzial_do_s > ?) AND firma_id IN ('
        . implode(',', array_fill(0, count($ids), '?')) . ')');
    $q->execute([$pid, $towar, czas_teraz(), ...$ids]);
    $suma = (float) $q->fetchColumn();
    // Zakłady zbudowane od zera nie odejmują nic od tła, ale do limitu właściciela się liczą.
    $q = polaczenie_bazy()->prepare("SELECT COALESCE(SUM(wielkosc), 0) FROM gosp_zaklady WHERE planeta_id = ? AND towar = ? AND udzial = 0 AND status IN ('budowa','czynny') AND firma_id IN (" . implode(',', array_fill(0, count($ids), '?')) . ')');
    $q->execute([$pid, $towar, ...$ids]);
    return $suma + (float) $q->fetchColumn() * zak_udzial_typowego($pid, $towar);
}

// Jaką część produkcji planety daje zakład typowy. Gdzie towaru nikt nie wytwarza, liczy się do zużycia.
function zak_udzial_typowego(int $pid, string $towar): float
{
    $q = polaczenie_bazy()->prepare('SELECT nazwa FROM mapa_planety WHERE id = ?');
    $q->execute([$pid]);
    $p = (string) $q->fetchColumn();
    $typowa = zak_slowniki()['wylanianie'][$towar]['typowa_doba'] ?? 0.0;
    if ($towar === 'energia') return $typowa / zak_energia_stala($p)['moc'];
    $r = ttd_rynek_bazowy($p, $towar);
    return $typowa / max(1.0, $r['prod'], $r['zuz']);
}

function zak_kup(array $u, array $w): array
{
    $klucz = is_string($w['klucz'] ?? null) ? $w['klucz'] : '';
    if (!preg_match('/^(\d+):([a-z0-9_]+):(\d+):(\d+)$/', $klucz, $m)) blad('Nie ma takiej oferty.', 404);
    $f = zak_moja_firma($u, (string) ($w['firma'] ?? ''));
    $fid = (string) $f['id'];
    $cenaMax = (int) ($w['cena_max'] ?? 0);
    $q = polaczenie_bazy()->prepare('SELECT id, nazwa FROM mapa_planety WHERE id = ?');
    $q->execute([(int) $m[1]]);
    $p = $q->fetch(PDO::FETCH_ASSOC);
    if (!$p || !mapa_planeta_widoczna((int) $p['id'], $u)) blad('Nie ma takiej planety na twojej mapie.', 404);
    $op = ksiega_op_formularza('zk:kup', $fid);

    return zak_polecenie(function (int $t) use ($u, $klucz, $m, $f, $fid, $cenaMax, $p, $op) {
        $db = polaczenie_bazy();
        $q = $db->prepare('SELECT id, firma_id FROM gosp_zaklady WHERE klucz = ? FOR UPDATE');
        $q->execute([$klucz]);
        $jest = $q->fetch(PDO::FETCH_ASSOC);
        if ($jest && (string) $jest['firma_id'] === $fid) return ['ok' => true, 'id' => (int) $jest['id']]; // ponowione żądanie
        $towar = $m[2];
        $pula = zak_pule((string) $p['nazwa'])[$towar] ?? 0.0;
        $o = null;
        foreach (zak_lista($p, $towar, $pula, $t, zak_wiersze([(int) $p['id']])) as $x) if (($x['klucz'] ?? '') === $klucz && $x['stan'] === 'oferta') $o = $x;
        if (!$o) blad('Ten zakład nie jest już na sprzedaż.', 409);
        $limit = (float) (rynek_ustawienie((string) $p['nazwa'])['udzial_max'] ?? gosp_oplata('udzial_max', 0.25));
        if (zak_udzial_wlasciciela($fid, (int) $p['id'], $towar) + $o['udzial'] > $limit + 1e-6) {
            blad('Za duży udział: firmy jednego właściciela mogą mieć najwyżej ' . round($limit * 100) . '% produkcji towaru na planecie.', 409);
        }
        $c = zak_wycen($o, (string) $p['nazwa'], $t);
        if ($c['cena'] > $cenaMax) blad('Cena wzrosła do ' . number_format($c['cena'], 0, ',', ' ') . ' kr. Sprawdź ofertę jeszcze raz.', 409);
        if ($jest) {
            $id = (int) $jest['id'];
            $db->prepare("UPDATE gosp_zaklady SET firma_id = ?, status = 'czynny', cena_zakupu = ?, kupiono_s = ?, moc = 100, auto_sprzedaz = 1, auto_npc = 0, auto_zakup = 1, zakup_npc = 1, cena_min_kr = NULL WHERE id = ?")
                ->execute([$fid, $c['cena_pelna'], $t, $id]);
        } else {
            $db->prepare("INSERT INTO gosp_zaklady (klucz, planeta_id, planeta, towar, profil, receptura, nazwa, firma_id, status, wielkosc, udzial, jakosc, zasob0_t, zasob_t, cena_zakupu, kupiono_s)
                VALUES (?,?,?,?,?,?,?,?,'czynny',?,?,?,?,?,?,?)")->execute([$klucz, (int) $p['id'], $p['nazwa'], $towar, $o['profil'], $o['receptura'], $o['nazwa'], $fid, $o['wielkosc'], $o['udzial'], $o['jakosc'],
                $o['zasob0_t'], $o['zasob_t'], $c['cena_pelna'], $t]);
            $id = (int) $db->lastInsertId();
        }
        // Kupowany obiekt sam podnosi limit kredytu (połowa ceny odkupu), więc doliczamy go, zanim pobierzemy zapłatę.
        $rach = (int) ksiega_rachunek_klucza('f:' . $fid, (string) $f['nazwa'])['id'];
        $db->prepare('UPDATE ksiega_rachunki SET kredyt_limit = GREATEST(kredyt_limit, ?) WHERE id = ? AND kredyt_limit IS NOT NULL')->execute([ksiega_limit_wylicz($fid), $rach]);
        $x = ksiega_obciaz('f:' . $fid, $c['cena'], 'Rynek zakładów', "Zakup: {$o['nazwa']}, {$p['nazwa']}", (string) $f['nazwa'], ['tryb' => 'zakup', 'swiat' => 'tlo', 'rodzaj' => 'zakup_zakladu'] + ($op ? ['op' => $op] : []));
        if ($x !== 'ok') blad('Firmie brakuje pieniędzy, także z kredytem. Cena: ' . number_format($c['cena'], 0, ',', ' ') . ' kr.', 409);
        zak_historia($id, $t, 'zakup', "Kupuje {$f['nazwa']}", $c['cena'], $fid, (string) $u['id']);
        return ['ok' => true, 'id' => $id, 'cena' => $c['cena']];
    });
}

function zak_sprzedaj_npc(array $u, int $id): array
{
    return zak_polecenie(function (int $t) use ($u, $id) {
        $z = zak_moj($u, $id);
        if ($z['status'] === 'budowa') blad('Najpierw anuluj budowę.', 409);
        $fid = (string) $z['firma_id'];
        $dlug = bank_konta(['f:' . $fid])['f:' . $fid]['zalegle'] ?? 0;
        $kr = zak_odkup($z);
        if ($kr === 0 && $dlug > 0) blad('Firma ma dług. Najpierw go spłać, potem porzucisz kopalnię.', 409);
        zak_oddaj_npc($z, $t, $kr > 0 ? 'sprzedaz' : 'porzucenie', $kr, (string) $u['id']);
        if ($kr > 0) ksiega_uznaj('f:' . $fid, $kr, 'Rynek zakładów', "Sprzedaż: {$z['nazwa']}, {$z['planeta']}", $fid, ['swiat' => 'tlo', 'rodzaj' => 'sprzedaz_zakladu']);
        return ['ok' => true, 'kwota' => $kr];
    });
}

function zak_ustaw(array $u, array $w): array
{
    return zak_polecenie(function () use ($u, $w) {
        $z = zak_moj($u, (int) ($w['id'] ?? 0));
        $pola = [];
        if (array_key_exists('moc', $w)) $pola['moc'] = (int) (rynek_liczba($w['moc'], 0, 100, 'Moc') ?? 100);
        foreach (['auto_sprzedaz', 'auto_npc', 'auto_zakup', 'zakup_npc'] as $k) if (array_key_exists($k, $w)) $pola[$k] = empty($w[$k]) ? 0 : 1;
        if (array_key_exists('cena_min', $w)) $pola['cena_min_kr'] = rynek_liczba($w['cena_min'], 0, 1e9, 'Cena minimalna');
        if (array_key_exists('nazwa', $w)) {
            $n = trim(preg_replace('/\s+/u', ' ', (string) $w['nazwa']));
            if (mb_strlen($n) < 3 || mb_strlen($n) > 60) blad('Nazwa musi mieć od 3 do 60 znaków.');
            $pola['nazwa'] = $n;
        }
        if (!$pola) blad('Nie ma czego zmienić.');
        polaczenie_bazy()->prepare('UPDATE gosp_zaklady SET ' . implode(', ', array_map(fn($k) => "{$k} = ?", array_keys($pola))) . ' WHERE id = ?')->execute([...array_values($pola), $z['id']]);
        return ['ok' => true];
    });
}

// Ręczna sprzedaż z magazynu albo zakup surowca. Przez ten sam rynek co automat, od razu na rachunek firmy.
function zak_handel(array $u, array $w): array
{
    $ile = rynek_liczba($w['ilosc'] ?? null, -1e9, 1e9, 'Ilość') ?? 0.0;
    $towar = (string) ($w['towar'] ?? '');
    if ($ile == 0.0 || !isset(rynek_towary()[$towar])) blad('Podaj towar i ilość.');
    if (towar_jednostka($towar) === 'szt' && abs($ile) != floor(abs($ile))) blad('Śmigacze sprzedaje się i kupuje w całych sztukach.');
    $op = ksiega_op_formularza('zk:handel', (string) (int) ($w['id'] ?? 0));
    return zak_polecenie(function (int $t) use ($u, $w, $ile, $towar, $op) {
        $db = polaczenie_bazy();
        $z = zak_moj($u, (int) ($w['id'] ?? 0));
        $fid = (string) $z['firma_id'];
        if ($op) {
            $q = $db->prepare('SELECT 1 FROM ksiega_operacje WHERE op = ?');
            $q->execute([$op]);
            if ($q->fetchColumn()) return ['ok' => true, 'powtorka' => true];
        }
        $npc = !empty($w['npc']);
        if ($ile > 0) {
            $strefa = isset($z['wy'][$towar]) ? 'wy' : 'we';
            $q = min($ile, $z[$strefa][$towar] ?? 0.0);
            if ($q < 0.001) blad('W magazynie nie ma tego towaru.', 409);
            $x = rynek_sprzedaj($z['planeta'], $towar, $q, $t, 0.0, $npc, $towar === 'smigacze');
            $suma = $x['t'] + $x['npc_t'];
            if ($suma <= 0) blad('Rynek planety nie kupi dziś więcej tego towaru.', 409);
            $z[$strefa][$towar] -= $suma;
            $kr = (int) round($x['kr'] + $x['npc_kr']);
            ksiega_uznaj('f:' . $fid, $kr, 'Rynek na miejscu', 'Sprzedaż: ' . zak_nazwa_towaru($towar), $fid, ['swiat' => 'rynek', 'rodzaj' => 'zaklady'] + ($op ? ['op' => $op] : []));
        } else {
            $robi = zak_zadania($z)[0]['receptura'];
            $potrzebne = $z['profil'] === 'elektrownia' ? [ZAK_PALIWO => 24 * ZAK_PALIWO_T_MWH] : (zak_slowniki()['receptury'][$robi]['we'] ?? []);
            if (!isset($potrzebne[$towar])) blad('Ten zakład nie używa tego towaru.', 409);
            $par = zak_parametry($z, $robi);
            $miejsce = max(0.0, $potrzebne[$towar] * $par['dobowa'] * $par['we_dob'] * 2 - ($z['we'][$towar] ?? 0.0));
            $q = min(-$ile, $miejsce);
            if ($q < 0.001) blad('Magazyn surowca jest pełny.', 409);
            $x = rynek_kup($z['planeta'], $towar, $q, $t, 0.0, $npc, $towar === 'smigacze');
            $suma = $x['t'] + $x['npc_t'];
            if ($suma <= 0) blad('Na rynku planety nie ma dziś tego towaru.', 409);
            $z['we'][$towar] = ($z['we'][$towar] ?? 0.0) + $suma;
            $kr = -(int) round($x['kr'] + $x['npc_kr']);
            if (ksiega_obciaz('f:' . $fid, -$kr, 'Dostawcy surowców', 'Zakup: ' . zak_nazwa_towaru($towar), $fid, ['tryb' => 'zakup', 'swiat' => 'rynek', 'rodzaj' => 'zaklady_surowce'] + ($op ? ['op' => $op] : [])) !== 'ok') blad('Firmie brakuje pieniędzy, także z kredytem.', 409);
        }
        zak_zapisz_stany($z);
        $s = ['transakcje' => []];
        zak_transakcja($s, $z, $towar, $ile > 0 ? 'sprzedaz' : 'kupno', $x);
        rynek_transakcje_zapisz(array_values($s['transakcje']), $t);
        rynek_zapisz($t);
        return ['ok' => true, 'ilosc_t' => round($suma, 1), 'kwota' => $kr];
    });
}

// ---------- kolejka, budowa, ulepszenia (SQL 093) ----------

function zak_wymagaj_rozwoju(): void
{
    if (!zak_rozwoj_dostepny()) blad('Budowa i ulepszenia jeszcze nie ruszyły: MG musi zaimportować plik 093_zaklady_rozwoj.sql.', 503);
}

function zak_technologie(string $fid): array
{
    if (!zak_rozwoj_dostepny()) return [];
    $q = polaczenie_bazy()->prepare('SELECT technologia FROM gosp_technologie_firm WHERE firma_id = ?');
    $q->execute([$fid]);
    return $q->fetchAll(PDO::FETCH_COLUMN);
}

// Receptury, które zakład może wykonywać: ten sam profil i technologia firmy.
function zak_receptury(array $z): array
{
    if (zak_parametry($z)['wydobycie'] || $z['receptura'] === null) return [];
    $tech = zak_technologie((string) $z['firma_id']);
    return array_filter(zak_slowniki()['receptury'], fn($r) => $r['profil'] === $z['profil'] && ($r['technologia'] === null || in_array($r['technologia'], $tech, true)));
}

function zak_kolejka(array $u, array $w): array
{
    zak_wymagaj_rozwoju();
    $lista = is_array($w['lista'] ?? null) ? array_values($w['lista']) : blad('Podaj kolejkę.');
    if (count($lista) > 10) blad('Kolejka mieści 10 pozycji.');
    return zak_polecenie(function () use ($u, $w, $lista) {
        $z = zak_moj($u, (int) ($w['id'] ?? 0));
        $moze = zak_receptury($z);
        $db = polaczenie_bazy();
        $db->prepare('DELETE FROM gosp_kolejka WHERE zaklad_id = ?')->execute([$z['id']]);
        $q = $db->prepare('INSERT INTO gosp_kolejka (zaklad_id, poz, receptura, ilosc_t, zostalo_t) VALUES (?,?,?,?,?)');
        foreach ($lista as $i => $x) {
            $r = is_array($x) && is_string($x['receptura'] ?? null) ? $x['receptura'] : '';
            if (!isset($moze[$r])) blad('Ten zakład nie wykona takiej receptury.', 409);
            $ile = rynek_liczba($x['ilosc'] ?? null, 0.1, 1e9, 'Ilość');
            $q->execute([$z['id'], $i + 1, $r, $ile, $ile]);
        }
        return ['ok' => true];
    });
}

// Materiały budowy za $kwota kr po cenach bazowych: [towar => t].
function zak_materialy(float $kwota): array
{
    $w = [];
    foreach (['permabeton' => 0.3, 'durastal' => 0.4, 'prefabrykaty' => 0.2, 'czesci_maszyn' => 0.1] as $towar => $udzial) {
        $c = rynek_towary()[$towar]['cena'] ?? 0;
        if ($c > 0) $w[$towar] = round($kwota * $udzial / $c, 1);
    }
    return array_filter($w);
}

// Zlecenie: gotówka od razu, materiały zakład kupuje sam w następnych rozliczeniach.
function zak_zlec(array $z, string $rodzaj, string $kod, int $koszt, int $wartosc, float $doby, int $t, ?string $op): int
{
    $db = polaczenie_bazy();
    $gotowka = (int) round($koszt * gosp_oplata('budowa_gotowka', 0.6));
    $db->prepare('INSERT INTO gosp_budowy (zaklad_id, rodzaj, kod, gotowka_kr, wartosc_kr, doby, zlecono_s) VALUES (?,?,?,?,?,?,?)')->execute([$z['id'], $rodzaj, $kod, $gotowka, $wartosc, $doby, $t]);
    $q = $db->prepare('INSERT INTO gosp_budowy_materialy (zaklad_id, towar, potrzeba_t) VALUES (?,?,?)');
    foreach (zak_materialy($koszt - $gotowka) as $towar => $ile) $q->execute([$z['id'], $towar, $ile]);
    $x = ksiega_obciaz('f:' . $z['firma_id'], $gotowka, 'Wykonawca budowy', ($rodzaj === 'nowy' ? 'Budowa: ' : 'Przebudowa: ') . $z['nazwa'], (string) $z['firma_id'], ['tryb' => 'zakup', 'swiat' => 'tlo', 'rodzaj' => 'budowa_zakladu'] + ($op ? ['op' => $op] : []));
    if ($x !== 'ok') blad('Firmie brakuje pieniędzy, także z kredytem. Od razu trzeba zapłacić ' . number_format($gotowka, 0, ',', ' ') . ' kr.', 409);
    return $gotowka;
}

// Co można w zakładzie ulepszyć: [['co', 'nazwa', 'opis', 'koszt', 'gotowka', 'doby', 'brak'], …].
function zak_mozliwe_ulepszenia(array $z): array
{
    if (!zak_rozwoj_dostepny() || $z['status'] !== 'czynny') return [];
    $p = zak_slowniki()['profile'][$z['profil']];
    $baza = $p['budowa_kr'] * $z['wielkosc'];
    $got = gosp_oplata('budowa_gotowka', 0.6);
    $w = [];
    if ($z['poziom'] < 5) {
        $k = (int) round($baza * gosp_oplata('poziom_koszt', 0.8) * $z['poziom']);
        $w[] = ['co' => 'poziom', 'nazwa' => 'Poziom ' . ($z['poziom'] + 1), 'opis' => 'Wydajność większa o 25% pierwszego poziomu; załoga i pobór prądu większe o 20%, konserwacja o 25%', 'koszt' => $k, 'gotowka' => (int) round($k * $got), 'doby' => round($p['budowa_dob'] * 0.5, 1), 'brak' => null];
    }
    $tech = zak_technologie((string) $z['firma_id']);
    foreach (zak_ulepszenia() as $kod => $u) {
        if (($u['profile'] && !in_array($z['profil'], $u['profile'], true)) || in_array($kod, $z['zamontowane'], true)) continue;
        $k = (int) round($baza * $u['cena_wsp']);
        $w[] = ['co' => $kod, 'nazwa' => $u['nazwa'], 'opis' => $u['opis'], 'koszt' => $k, 'gotowka' => (int) round($k * $got), 'doby' => $u['doby'],
            'brak' => $u['technologia'] !== null && !in_array($u['technologia'], $tech, true) ? 'Firma nie ma licencji na tę technologię' : null];
    }
    return $w;
}

function zak_ulepsz(array $u, array $w): array
{
    zak_wymagaj_rozwoju();
    $op = ksiega_op_formularza('zk:ulepsz', (string) (int) ($w['id'] ?? 0));
    return zak_polecenie(function (int $t) use ($u, $w, $op) {
        $z = zak_moj($u, (int) ($w['id'] ?? 0));
        if ($z['budowa']) blad('W zakładzie trwa już budowa.', 409);
        $x = null;
        foreach (zak_mozliwe_ulepszenia($z) as $m) if ($m['co'] === ($w['co'] ?? '')) $x = $m;
        if (!$x) blad('Tego nie można teraz zamontować.', 409);
        if ($x['brak']) blad($x['brak'] . '.', 403);
        if ($x['koszt'] > (int) ($w['cena_max'] ?? 0)) blad('Cena się zmieniła. Sprawdź ją jeszcze raz.', 409);
        $kr = zak_zlec($z, $x['co'] === 'poziom' ? 'poziom' : 'ulepszenie', $x['co'] === 'poziom' ? '' : $x['co'], $x['koszt'], $x['koszt'], (float) $x['doby'], $t, $op);
        zak_historia($z['id'], $t, 'ulepszenie', 'Zlecono: ' . $x['nazwa'], $kr, (string) $z['firma_id'], (string) $u['id']);
        return ['ok' => true, 'kwota' => $kr];
    });
}

// Zakład typowej wielkości razy $wielkosc, zbudowany od zera. Nic nie przejmuje od tła, więc dokłada towar na rynek.
function zak_projekt(array $p, string $towar, float $wielkosc, int $t): array
{
    $w = zak_slowniki()['wylanianie'][$towar];
    $prof = zak_slowniki()['profile'][$w['profil']];
    $z = ['towar' => $towar, 'profil' => $w['profil'], 'receptura' => $w['receptura'], 'wielkosc' => $wielkosc, 'udzial' => 0.0, 'poziom' => 1, 'jakosc' => 1.0, 'ulepszenia' => [], 'zasob0_t' => null, 'zasob_t' => null];
    if ($prof['wydobycie']) $z['zasob0_t'] = $z['zasob_t'] = round($w['typowa_doba'] * $wielkosc * ZAK_ROK_DOB * 6);
    $c = zak_wycen($z, (string) $p['nazwa'], $t);
    $koszt = (int) round($c['cena_pelna'] * gosp_oplata('budowa_nowa', 1.25));
    $got = (int) round($koszt * gosp_oplata('budowa_gotowka', 0.6));
    return ['z' => $z, 'c' => $c, 'koszt' => $koszt, 'gotowka' => $got, 'doby' => $prof['budowa_dob'], 'prof' => $prof];
}

// Co można budować na planecie: kopalnie tylko tam, gdzie surowiec już się wydobywa; resztę wszędzie, gdzie jest rynek.
function zak_do_budowy(array $p): array
{
    $pule = zak_pule((string) $p['nazwa']);
    if (!$pule) return [];
    $w = [];
    foreach (zak_slowniki()['wylanianie'] as $towar => $x) {
        if ($x['receptura'] === null && $towar !== 'energia' && !isset($pule[$towar])) continue;
        if ($towar === 'energia' || isset(rynek_towary()[$towar])) $w[] = (string) $towar;
    }
    return $w;
}

function zak_buduj(array $u, array $w): array
{
    zak_wymagaj_rozwoju();
    $p = ttd_planeta((string) ($w['planeta'] ?? ''), $u);
    $f = zak_moja_firma($u, (string) ($w['firma'] ?? ''));
    $fid = (string) $f['id'];
    $towar = (string) ($w['towar'] ?? '');
    if (!in_array($towar, zak_do_budowy($p), true)) blad('Tego nie da się tu zbudować.', 409);
    $wielkosc = rynek_liczba($w['wielkosc'] ?? null, 0.1, 3, 'Wielkość') ?? 1.0;
    $nonce = preg_replace('/[^a-zA-Z0-9-]/', '', (string) ($w['nonce'] ?? ''));
    if (strlen($nonce) < 8 || strlen($nonce) > 40) blad('Odśwież stronę i spróbuj jeszcze raz.');
    return zak_polecenie(function (int $t) use ($u, $w, $p, $f, $fid, $towar, $wielkosc, $nonce) {
        $db = polaczenie_bazy();
        $klucz = "b:{$fid}:{$nonce}";
        $q = $db->prepare('SELECT id FROM gosp_zaklady WHERE klucz = ?');
        $q->execute([$klucz]);
        if ($id = $q->fetchColumn()) return ['ok' => true, 'id' => (int) $id];
        $x = zak_projekt($p, $towar, $wielkosc, $t);
        if ($x['koszt'] > (int) ($w['cena_max'] ?? 0)) blad('Koszt wzrósł do ' . number_format($x['koszt'], 0, ',', ' ') . ' kr. Sprawdź projekt jeszcze raz.', 409);
        $limit = (float) (rynek_ustawienie((string) $p['nazwa'])['udzial_max'] ?? gosp_oplata('udzial_max', 0.25));
        if (zak_udzial_wlasciciela($fid, (int) $p['id'], $towar) + $wielkosc * zak_udzial_typowego((int) $p['id'], $towar) > $limit + 1e-6) {
            blad('Za duży udział: firmy jednego właściciela mogą mieć najwyżej ' . round($limit * 100) . '% produkcji towaru na planecie. Zmniejsz zakład.', 409);
        }
        $z = $x['z'];
        $nazwa = $x['prof']['nazwa_obiektu'] . ' ' . ZAK_IMIONA[ttd_los($klucz, 'imie', count(ZAK_IMIONA))] . '-' . (10 + ttd_los($klucz, 'nr', 90));
        $db->prepare("INSERT INTO gosp_zaklady (klucz, planeta_id, planeta, towar, profil, receptura, nazwa, firma_id, status, wielkosc, udzial, jakosc, zasob0_t, zasob_t, cena_zakupu, kupiono_s)
            VALUES (?,?,?,?,?,?,?,?,'budowa',?,0,1,?,?,?,?)")->execute([$klucz, (int) $p['id'], $p['nazwa'], $towar, $z['profil'], $z['receptura'], $nazwa, $fid, $wielkosc, $z['zasob0_t'], $z['zasob_t'], $x['c']['cena_pelna'], $t]);
        $id = (int) $db->lastInsertId();
        $kr = zak_zlec(['id' => $id, 'firma_id' => $fid, 'nazwa' => $nazwa], 'nowy', '', $x['koszt'], 0, (float) $x['doby'], $t, "zk:buduj:{$fid}:{$nonce}");
        zak_historia($id, $t, 'budowa', "Budowę zleca {$f['nazwa']}", $kr, $fid, (string) $u['id']);
        return ['ok' => true, 'id' => $id, 'kwota' => $kr];
    });
}

function zak_anuluj(array $u, int $id): array
{
    zak_wymagaj_rozwoju();
    return zak_polecenie(function (int $t) use ($u, $id) {
        $z = zak_moj($u, $id);
        $b = $z['budowa'] ?? blad('Nic się tu nie buduje.', 409);
        if ($b['koniec_s'] !== null) blad('Materiały są już na miejscu i prace trwają. Za późno na anulowanie.', 409);
        $kr = (int) floor($b['gotowka_kr'] * 0.8);
        $db = polaczenie_bazy();
        $db->prepare('DELETE FROM gosp_budowy WHERE zaklad_id = ?')->execute([$id]);
        if ($b['rodzaj'] === 'nowy') {
            zak_oddaj_npc(['status' => 'wyczerpany'] + $z, $t, 'porzucenie', 0, (string) $u['id']);
        } else { // zebrane materiały można sprzedać z magazynu
            foreach ($z['bud'] as $towar => $ile) { $z['wy'][$towar] = ($z['wy'][$towar] ?? 0.0) + $ile; $z['bud'][$towar] = 0.0; }
            zak_zapisz_stany($z);
            zak_historia($id, $t, 'ulepszenie', 'Anulowano', $kr, (string) $z['firma_id'], (string) $u['id']);
        }
        if ($kr > 0) ksiega_uznaj('f:' . $z['firma_id'], $kr, 'Wykonawca budowy', 'Anulowana budowa: ' . $z['nazwa'], (string) $z['firma_id'], ['swiat' => 'tlo', 'rodzaj' => 'zwrot']);
        return ['ok' => true, 'kwota' => $kr, 'nowy' => $b['rodzaj'] === 'nowy'];
    });
}

// Dane budowy dla karty zakładu.
function zak_opis_budowy(array $z): ?array
{
    if (!($b = $z['budowa'])) return null;
    return ['nazwa' => $b['rodzaj'] === 'nowy' ? 'Budowa zakładu' : ($b['rodzaj'] === 'poziom' ? 'Poziom ' . ($z['poziom'] + 1) : (zak_ulepszenia()[$b['kod']]['nazwa'] ?? $b['kod'])),
        'koniec_s' => $b['koniec_s'], 'doby' => $b['doby'], 'zwrot' => $b['koniec_s'] === null ? (int) floor($b['gotowka_kr'] * 0.8) : null,
        'materialy' => array_map(fn($k, $n) => ['towar' => $k, 'nazwa' => zak_nazwa_towaru((string) $k), 'potrzeba' => round($n, 1), 'jest' => round($z['bud'][$k] ?? 0.0, 1)], array_keys($b['materialy']), $b['materialy'])];
}

// ---------- odczyt ----------

const ZAK_STANY = ['brak_surowca' => 'brakuje surowca', 'brak_paliwa' => 'brakuje paliwa', 'pelny_magazyn' => 'magazyn pełny', 'dlug' => 'stoi z powodu długu', 'ograniczony' => 'ograniczony', 'prad' => 'za mało prądu na planecie',
    'zatrzymany' => 'zatrzymany przez ciebie'];

function zak_skrot(array $z, array $firmy): array
{
    $par = zak_parametry($z);
    $q = polaczenie_bazy()->prepare('SELECT * FROM gosp_zaklady_dni WHERE zaklad_id = ? ORDER BY okno_s DESC LIMIT 30');
    $q->execute([$z['id']]);
    $dni = $q->fetchAll(PDO::FETCH_ASSOC);
    // Średnia z ostatnich okien: co najmniej 3 doby świata, jeśli tyle już minęło.
    $s = ['czas_s' => 0, 'produkcja_t' => 0, 'przychod_kr' => 0, 'surowce_kr' => 0, 'oplata_kr' => 0, 'utrzymanie_kr' => 0];
    foreach ($dni as $d) {
        if ($s['czas_s'] >= 3 * 86400) break;
        foreach ($s as $k => $v) $s[$k] += (float) $d[$k];
    }
    $n = max(1, $s['czas_s']) / 86400;
    return ['id' => $z['id'], 'nazwa' => $z['nazwa'], 'planeta' => $z['planeta'], 'planeta_id' => $z['planeta_id'], 'firma' => $z['firma_id'], 'firma_nazwa' => $firmy[$z['firma_id']] ?? '', 'towar' => $z['towar'],
        'towar_nazwa' => zak_nazwa_towaru($z['towar']), 'profil' => $z['profil'], 'status' => $z['status'], 'poziom' => $z['poziom'], 'moc' => $z['moc'], 'stan_opis' => ZAK_STANY[$z['stan_opis']] ?? '',
        'dobowa' => round($par['dobowa'], 1), 'wy_t' => round($par['wy_t'], 1), 'zloze' => $z['zasob0_t'] > 0 ? round(max(0, $z['zasob_t']) / $z['zasob0_t'], 4) : null, 'odkup' => zak_odkup($z),
        'srednio' => $s['czas_s'] > 0 ? ['produkcja' => round($s['produkcja_t'] / $n, 1), 'zysk' => (int) round(($s['przychod_kr'] - $s['surowce_kr'] - $s['oplata_kr'] - $s['utrzymanie_kr']) / $n),
            'przychod' => (int) round($s['przychod_kr'] / $n), 'surowce' => (int) round($s['surowce_kr'] / $n), 'oplata' => (int) round($s['oplata_kr'] / $n), 'utrzymanie' => (int) round($s['utrzymanie_kr'] / $n)] : null,
        'dni' => array_map(fn($d) => ['od_s' => (int) $d['okno_s'], 'czas_s' => (int) $d['czas_s'], 'produkcja' => round((float) $d['produkcja_t'], 1),
            'zysk' => (int) round((float) $d['przychod_kr'] - (float) $d['surowce_kr'] - (float) $d['oplata_kr'] - (float) $d['utrzymanie_kr'])], array_reverse($dni))];
}

function zak_karta(array $z, array $firmy, int $t): array
{
    $db = polaczenie_bazy();
    $zak_towar = fn(string $k, float $ile, string $strefa) => ['towar' => $k, 'nazwa' => zak_nazwa_towaru($k), 't' => round($ile, 1), 'strefa' => $strefa] + array_intersect_key(rynek_kwotuj($z['planeta'], $k, 0.0, $t), ['cena_sprzedazy' => 1, 'cena_zakupu' => 1, 'wolne_t' => 1, 'chlonnosc_t_doba' => 1]);
    $par = zak_parametry($z);
    $r = $z['receptura'] !== null ? zak_slowniki()['receptury'][$z['receptura']] : null;
    if ($r && ($zad = zak_zadania($z)[0])['receptura'] !== $z['receptura']) { $r = zak_slowniki()['receptury'][$zad['receptura']]; $par = zak_parametry($z, $zad['receptura']); }
    $we = $z['profil'] === 'elektrownia' ? [ZAK_PALIWO => 24 * ZAK_PALIWO_T_MWH] : ($r['we'] ?? []);
    $magazyn = [];
    foreach ($we as $k => $na) $magazyn[] = $zak_towar((string) $k, $z['we'][$k] ?? 0.0, 'we') + ['na_dobe' => round($na * $par['dobowa'] * $par['strata'], 1)];
    $wyrob = $r['wyrob'] ?? $z['towar'];
    if ($wyrob !== 'energia') $magazyn[] = $zak_towar($wyrob, $z['wy'][$wyrob] ?? 0.0, 'wy') + ['pojemnosc' => round($par['wy_t'], 1)];
    foreach (['we' => $we, 'wy' => [$wyrob => 1]] as $strefa => $juz) foreach ($z[$strefa] as $k => $ile) if ($ile >= 0.05 && !isset($juz[$k])) $magazyn[] = $zak_towar((string) $k, $ile, $strefa);
    $q = $db->prepare('SELECT czas_s, zdarzenie, opis, kwota FROM gosp_zaklady_historia WHERE zaklad_id = ? ORDER BY id DESC LIMIT 20');
    $q->execute([$z['id']]);
    $q2 = $db->prepare('SELECT zapas_dob, zasilanie FROM gosp_energia WHERE planeta_id = ?');
    $q2->execute([$z['planeta_id']]);
    $en = $q2->fetch(PDO::FETCH_ASSOC);
    $d = in_array($z['status'], ['czynny', 'budowa'], true) ? zak_dochod($z, $z['planeta'], $t) : null;
    return zak_skrot($z, $firmy) + ['receptura' => $r['nazwa'] ?? null, 'magazyn' => $magazyn, 'moc_limit' => $z['moc_limit'], 'auto_sprzedaz' => $z['auto_sprzedaz'], 'auto_npc' => $z['auto_npc'], 'auto_zakup' => $z['auto_zakup'],
        'zakup_npc' => $z['zakup_npc'], 'cena_min' => $z['cena_min_kr'], 'jakosc' => $z['jakosc'], 'wielkosc' => $z['wielkosc'], 'personel' => $par['personel'], 'energia_mw' => round($par['mw'], 1),
        'prognoza' => $d ? ['sprzedaz' => (int) round($d['sprzedaz']), 'surowce' => (int) round($d['surowce']), 'stale' => (int) round($d['stale']), 'dochod' => (int) round($d['dochod'])] : null,
        'dni_zloza' => $z['zasob0_t'] > 0 ? (int) round(zak_dni_do_konca($z['zasob_t'], $z['zasob0_t'], max(0.01, $par['dobowa'] * max(1, $z['moc']) / 100))) : null,
        'zasilanie' => $en ? round((float) $en['zasilanie'], 3) : 1, 'paliwo_dob' => $en ? round((float) $en['zapas_dob'], 1) : 30, 'cena_zakupu' => $z['cena_zakupu'], 'kupiono_s' => $z['kupiono_s'],
        'historia' => $q->fetchAll(PDO::FETCH_ASSOC), 'wydarzenia' => gosp_wyd_opis($z['planeta'], $t), 'rynek_otwarty' => rynek_otwarty($z['planeta']),
        'rozwoj' => zak_rozwoj_dostepny(), 'budowa' => zak_opis_budowy($z), 'ulepszenia' => zak_mozliwe_ulepszenia($z),
        'zamontowane' => array_map(fn($k) => zak_ulepszenia()[$k]['nazwa'], $z['zamontowane']),
        'receptury' => array_values(array_map(fn($r) => ['kod' => $r['kod'], 'nazwa' => $r['nazwa'], 'wlasna' => $r['kod'] === $z['receptura'], 't_doba' => round(zak_parametry($z, $r['kod'])['dobowa'], 1),
            'surowce' => array_map(fn($k, $n) => ['nazwa' => zak_nazwa_towaru((string) $k), 'na_tone' => $n], array_keys($r['we']), $r['we'])], zak_receptury($z))),
        'kolejka' => array_values(array_map(fn($k) => ['nazwa' => zak_slowniki()['receptury'][$k['receptura']]['nazwa'] ?? $k['receptura']] + $k, $z['kolejka']))];
}

function zak_nazwy_firm(): array
{
    return array_column(wczytaj('firmy', firmy_puste())['firmy'] ?? [], 'nazwa', 'id');
}

// Najtańsze oferty towaru w galaktyce: najwyżej 30 planet o największej produkcji, z każdej dwie najtańsze.
function zak_szukaj(string $towar, array $u, int $t): array
{
    $w = zak_slowniki()['wylanianie'][$towar] ?? blad('Takiego zakładu nikt nie sprzedaje.', 404);
    if ($towar === 'energia') blad('Elektrowni szukaj na karcie planety.', 400);
    $q = polaczenie_bazy()->prepare('SELECT r.planeta, p.id, r.produkcja_t_doba AS q FROM gosp_rynek r JOIN mapa_planety p ON p.nazwa = r.planeta
        WHERE r.towar = ? AND r.obieg = ? AND r.produkcja_t_doba > 0 ORDER BY r.produkcja_t_doba DESC LIMIT 30');
    $q->execute([$towar, TTD_OBIEG]);
    $ukryte = array_flip(array_column(planety_niewidoczne_dla($u), 'id'));
    $planety = array_filter($q->fetchAll(PDO::FETCH_ASSOC), fn($p) => !isset($ukryte[(string) $p['id']]));
    rynek_wczytaj(array_column($planety, 'planeta'));
    $wiersze = zak_wiersze(array_column($planety, 'id'));
    $lista = [];
    foreach ($planety as $p) {
        $tu = [];
        foreach (zak_lista(['id' => (int) $p['id'], 'nazwa' => $p['planeta']], $towar, (float) $p['q'], $t, $wiersze) as $z) if ($z['stan'] === 'oferta') $tu[] = zak_oferta($z, (string) $p['planeta'], $t, []);
        usort($tu, fn($a, $b) => $a['cena'] <=> $b['cena']);
        array_push($lista, ...array_slice($tu, 0, 2));
    }
    usort($lista, fn($a, $b) => $a['cena'] <=> $b['cena']);
    return array_slice($lista, 0, 60);
}

// Firmy gracza ze środkami (saldo i wolny kredyt).
function zak_moje_srodki(array $u): array
{
    $firmy = ttd_moje_firmy($u);
    $konta = $firmy ? bank_konta(array_map(fn($id) => 'f:' . $id, array_map('strval', array_keys($firmy)))) : [];
    return array_values(array_map(function (array $f) use ($konta) {
        $k = $konta['f:' . $f['id']] ?? null;
        return ['id' => (string) $f['id'], 'nazwa' => (string) $f['nazwa'], 'saldo' => (int) ($k['saldo'] ?? 0), 'srodki' => (int) ($k['srodki'] ?? 0), 'zalegle' => (int) ($k['zalegle'] ?? 0)];
    }, $firmy));
}

// Rodzaje zakładów do listy wyboru: [['towar', 'nazwa', 'profil', 'profil_nazwa'], …].
function zak_rodzaje(): array
{
    $s = zak_slowniki();
    $w = [];
    foreach ($s['wylanianie'] as $towar => $x) if ($towar !== 'energia' && isset(rynek_towary()[$towar])) $w[] = ['towar' => $towar, 'nazwa' => zak_nazwa_towaru((string) $towar), 'profil' => $x['profil'], 'profil_nazwa' => $s['profile'][$x['profil']]['nazwa']];
    usort($w, fn($a, $b) => [$a['profil_nazwa'], $a['nazwa']] <=> [$b['profil_nazwa'], $b['nazwa']]);
    return $w;
}

// ---------- MG ----------

function zak_mg_lista(int $t): array
{
    $firmy = zak_nazwy_firm();
    $w = [];
    foreach (zak_wczytaj("status <> 'npc' AND firma_id IS NOT NULL") as $z) $w[] = array_diff_key(zak_skrot($z, $firmy), ['dni' => 1]) + ['moc_limit' => $z['moc_limit'], 'jakosc' => $z['jakosc'], 'zasob_t' => $z['zasob_t'], 'zasob0_t' => $z['zasob0_t']];
    $wind = polaczenie_bazy()->query('SELECT * FROM gosp_zaklady_windykacja')->fetchAll(PDO::FETCH_ASSOC);
    $fid = array_values(array_unique(array_column($w, 'firma')));
    $konta = $fid && bank_ksiega() ? bank_konta(array_map(fn($f) => 'f:' . $f, $fid)) : [];
    $odr = array_column($wind, 'odroczono_do_s', 'firma_id');
    return ['zaklady' => $w, 'firmy' => array_map(fn($f) => ['id' => $f, 'nazwa' => $firmy[$f] ?? $f, 'odroczono_do_s' => max(0, (int) ($odr[$f] ?? 0))] + ($konta['f:' . $f] ?? []), $fid),
        'wszystkie_firmy' => array_map(fn($id, $n) => ['id' => (string) $id, 'nazwa' => $n], array_keys($firmy), $firmy),
        'technologie' => zak_rozwoj_dostepny() ? polaczenie_bazy()->query('SELECT kod, nazwa, opis FROM gosp_technologie ORDER BY nazwa')->fetchAll(PDO::FETCH_ASSOC) : [],
        'nadane' => zak_rozwoj_dostepny() ? polaczenie_bazy()->query('SELECT firma_id, technologia FROM gosp_technologie_firm')->fetchAll(PDO::FETCH_ASSOC) : [],
        'energia' => polaczenie_bazy()->query('SELECT planeta, zapas_dob, moc_mnoznik, zasilanie FROM gosp_energia ORDER BY planeta')->fetchAll(PDO::FETCH_ASSOC)];
}

function zak_mg_zapisz(array $mg, array $w, string $powod): array
{
    return zak_polecenie(function (int $t) use ($mg, $w, $powod) {
        $id = (int) ($w['id'] ?? 0);
        $z = zak_wczytaj('id = ?', [$id], true)[$id] ?? blad('Nie ma takiego zakładu.', 404);
        $pola = [];
        $liczby = ['moc_limit' => [0, 100, 'Limit mocy'], 'poziom' => [1, 5, 'Poziom'], 'jakosc' => [0.1, 5, 'Jakość']];
        if ($z['zasob0_t'] !== null) $liczby['zasob_t'] = [0, 1e15, 'Złoże'];
        foreach ($liczby as $k => [$od, $do, $n]) if (($v = rynek_liczba($w[$k] ?? null, $od, $do, $n)) !== null) $pola[$k] = in_array($k, ['moc_limit', 'poziom'], true) ? (int) $v : $v;
        if (trim((string) ($w['nazwa'] ?? '')) !== '') $pola['nazwa'] = mb_substr(trim((string) $w['nazwa']), 0, 120);
        if (($f = (string) ($w['firma'] ?? '')) !== '' && $f !== $z['firma_id']) {
            if (!isset(zak_nazwy_firm()[$f])) blad('Nie ma takiej firmy.', 404);
            $pola['firma_id'] = $f;
        }
        if (isset($pola['zasob_t']) && $pola['zasob_t'] > ZAK_ZLOZE_KONIEC * $z['zasob0_t']) {
            $pola['zasob0_t'] = max($z['zasob0_t'], $pola['zasob_t']);
            // Odnowione złoże: kopalnia rusza; przed odkryciem następnego złoża zatrzymuje swój udział (O7).
            if ($z['status'] === 'wyczerpany') {
                $pola['status'] = 'czynny';
                if ($z['udzial_do_s'] !== null && $z['udzial_do_s'] <= $t) $pola['udzial'] = 0;
                $pola['udzial_do_s'] = null;
            }
        }
        if (!$pola) blad('Nie ma czego zmienić.');
        polaczenie_bazy()->prepare('UPDATE gosp_zaklady SET ' . implode(', ', array_map(fn($k) => "{$k} = ?", array_keys($pola))) . ' WHERE id = ?')->execute([...array_values($pola), $id]);
        gosp_mg_zapisz($mg, 'mg_zaklad_zapisz', 'zaklad', (string) $id, $powod, array_intersect_key($z, $pola), $pola);
        zak_historia($id, $t, 'mg', 'Decyzja urzędowa', 0, $pola['firma_id'] ?? $z['firma_id'], (string) $mg['id']);
        return ['ok' => true];
    });
}

// ---------- akcje ----------

function obsluz_zaklady(string $akcja, bool $post): void
{
    $u = str_starts_with($akcja, 'mg_') ? wymagaj_mg() : wymagaj_logowania();
    $odczyt = ['zaklady', 'zaklad_oferty', 'zaklad', 'zaklad_budowa', 'mg_zaklady'];
    if ($post === in_array($akcja, $odczyt, true)) blad('Zła metoda.', 405);
    if ($akcja === 'zaklady' && ($p = zaklady_brak())) odpowiedz(['gotowe' => false, 'powod' => $p, 'firmy' => [], 'zaklady' => [], 'rodzaje' => []]);
    zaklady_wymagaj();
    gosp_wymagaj('ksiega');
    $w = $post ? wejscie() : $_GET;
    $tekst = fn(string $k) => is_scalar($w[$k] ?? null) ? trim((string) $w[$k]) : '';
    if (!$post) {
        try { gosp_rozlicz_odczyt(); } catch (Throwable $e) { dziennik_bledow('zaklady: ' . $e->getMessage() . ' w ' . basename($e->getFile()) . ':' . $e->getLine()); }
        rynek_zapomnij();
    }
    $t = czas_teraz();

    switch ($akcja) {

        case 'zaklady':
            $srodki = zak_moje_srodki($u);
            $fid = array_column($srodki, 'id');
            $lista = $fid ? zak_wczytaj('firma_id IN (' . implode(',', array_fill(0, count($fid), '?')) . ')', $fid) : [];
            $nazwy = array_column($srodki, 'nazwa', 'id');
            odpowiedz(['gotowe' => true, 'blokada' => zaklady_blokada(), 'mg' => ($u['rola'] ?? '') === 'mg', 'firmy' => $srodki, 'zaklady' => array_values(array_map(fn($z) => array_diff_key(zak_skrot($z, $nazwy), ['dni' => 1]), $lista)), 'rodzaje' => zak_rodzaje()]);

        case 'zaklad_oferty':
            $srodki = zak_moje_srodki($u);
            if ($tekst('planeta') === '') odpowiedz(['firmy' => $srodki, 'oferty' => zak_szukaj($tekst('towar'), $u, $t)]);
            $p = ttd_planeta($tekst('planeta'), $u);
            $nazwy = zak_nazwy_firm();
            $wiersze = zak_wiersze([(int) $p['id']]);
            $oferty = [];
            foreach (zak_pule((string) $p['nazwa']) as $towar => $pula) {
                if ($tekst('towar') !== '' && $tekst('towar') !== $towar) continue;
                foreach (zak_lista($p, (string) $towar, $pula, $t, $wiersze) as $z) $oferty[] = zak_oferta($z, (string) $p['nazwa'], $t, $nazwy);
            }
            odpowiedz(['firmy' => $srodki, 'planeta' => $p['nazwa'], 'oferty' => $oferty, 'wydarzenia' => gosp_wyd_opis((string) $p['nazwa'], $t), 'rynek_otwarty' => rynek_otwarty((string) $p['nazwa'])]);

        case 'zaklad':
            $z = zak_moj($u, (int) $tekst('id'), false);
            odpowiedz(['zaklad' => zak_karta($z, zak_nazwy_firm(), $t)]);

        case 'zaklad_kup':
            odpowiedz(zak_kup($u, $w));

        case 'zaklad_ustaw':
            odpowiedz(zak_ustaw($u, $w));

        case 'zaklad_handel':
            odpowiedz(zak_handel($u, $w));

        case 'zaklad_sprzedaj':
            odpowiedz(zak_sprzedaj_npc($u, (int) ($w['id'] ?? 0)));

        case 'zaklad_kolejka':
            odpowiedz(zak_kolejka($u, $w));

        case 'zaklad_ulepsz':
            odpowiedz(zak_ulepsz($u, $w));

        case 'zaklad_buduj':
            odpowiedz(zak_buduj($u, $w));

        case 'zaklad_budowa_anuluj':
            odpowiedz(zak_anuluj($u, (int) ($w['id'] ?? 0)));

        case 'zaklad_budowa':
            zak_wymagaj_rozwoju();
            $p = ttd_planeta($tekst('planeta'), $u);
            $lista = [];
            foreach (zak_do_budowy($p) as $towar) {
                $x = zak_projekt($p, $towar, 1.0, $t);
                $lista[] = ['towar' => $towar, 'towar_nazwa' => zak_nazwa_towaru($towar), 'profil' => $x['z']['profil'], 'koszt' => $x['koszt'], 'gotowka' => $x['gotowka'], 'doby' => $x['doby'], 'dobowa' => $x['c']['dobowa'], 'dochod' => $x['c']['dochod'],
                    'chlonnosc' => $x['c']['chlonnosc'], 'udzial' => round(zak_udzial_typowego((int) $p['id'], $towar), 4),
                    'materialy' => array_map(fn($k, $n) => ['nazwa' => zak_nazwa_towaru((string) $k), 't' => $n], array_keys($m = zak_materialy($x['koszt'] - $x['gotowka'])), $m)];
            }
            odpowiedz(['firmy' => zak_moje_srodki($u), 'planeta' => $p['nazwa'], 'projekty' => $lista, 'limit' => (float) (rynek_ustawienie((string) $p['nazwa'])['udzial_max'] ?? gosp_oplata('udzial_max', 0.25))]);

        case 'mg_technologia':
            zak_wymagaj_rozwoju();
            $powod = gosp_powod();
            $fid = $tekst('firma');
            if (!isset(zak_nazwy_firm()[$fid])) blad('Nie ma takiej firmy.', 404);
            $kod = $tekst('kod');
            $nadaj = !empty($w['nadaj']);
            gosp_transakcja(function () use ($u, $akcja, $powod, $fid, $kod, $nadaj, $t) {
                $db = polaczenie_bazy();
                $q = $db->prepare('SELECT 1 FROM gosp_technologie WHERE kod = ?');
                $q->execute([$kod]);
                if (!$q->fetchColumn()) blad('Nie ma takiej technologii.', 404);
                if ($nadaj) $db->prepare('INSERT IGNORE INTO gosp_technologie_firm (firma_id, technologia, nadano_s) VALUES (?,?,?)')->execute([$fid, $kod, $t]);
                else $db->prepare('DELETE FROM gosp_technologie_firm WHERE firma_id = ? AND technologia = ?')->execute([$fid, $kod]);
                gosp_mg_zapisz($u, $akcja, 'firma', $fid, $powod, null, ['technologia' => $kod, 'nadana' => $nadaj]);
            });
            odpowiedz(['ok' => true]);

        case 'mg_zaklady':
            odpowiedz(zak_mg_lista($t));

        case 'mg_zaklad_zapisz':
            odpowiedz(zak_mg_zapisz($u, $w, gosp_powod()));

        case 'mg_zaklad_energia':
            $powod = gosp_powod();
            $p = rynek_planeta_mapy($tekst('planeta')) ?? blad('Nie ma takiej planety.', 404);
            $zapas = rynek_liczba($w['zapas_dob'] ?? null, 0, 60, 'Zapas paliwa') ?? 30.0;
            $moc = rynek_liczba($w['moc_mnoznik'] ?? null, 0, 5, 'Moc elektrowni') ?? 1.0;
            zak_polecenie(function (int $t) use ($u, $akcja, $powod, $p, $zapas, $moc) {
                polaczenie_bazy()->prepare('INSERT INTO gosp_energia (planeta_id, planeta, zapas_dob, moc_mnoznik, stan_s) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE zapas_dob = VALUES(zapas_dob), moc_mnoznik = VALUES(moc_mnoznik)')
                    ->execute([$p['id'], $p['nazwa'], $zapas, $moc, $t]);
                gosp_mg_zapisz($u, $akcja, 'planeta', (string) $p['id'], $powod, null, ['planeta' => $p['nazwa'], 'zapas_dob' => $zapas, 'moc_mnoznik' => $moc]);
            });
            odpowiedz(['ok' => true]);

        case 'mg_windykacja_odrocz':
        case 'mg_zaleglosc_umorz':
        case 'mg_kredyt_limit':
            $powod = gosp_powod();
            $fid = $tekst('firma');
            $nazwa = zak_nazwy_firm()[$fid] ?? blad('Nie ma takiej firmy.', 404);
            $liczba = $akcja === 'mg_zaleglosc_umorz' ? 0.0 : (rynek_liczba($w[$akcja === 'mg_kredyt_limit' ? 'limit' : 'dni'] ?? null, 0, 1e11, 'Wartość') ?? blad('Podaj wartość.'));
            $po = zak_polecenie(function (int $t) use ($u, $akcja, $powod, $fid, $nazwa, $liczba) {
                $db = ksiega_db();
                $id = (int) ksiega_rachunek_klucza('f:' . $fid, $nazwa)['id'];
                $r = ksiega_zablokuj([$id])[$id];
                if ($akcja === 'mg_windykacja_odrocz') {
                    $przed = null;
                    $po = ['odroczono_do_s' => $t + (int) round(min(3680, $liczba) * 86400)];
                    $db->prepare('INSERT INTO gosp_zaklady_windykacja (firma_id, zatrzymano_real_s, odroczono_do_s) VALUES (?,0,?) ON DUPLICATE KEY UPDATE zatrzymano_real_s = 0, odroczono_do_s = VALUES(odroczono_do_s)')->execute([$fid, $po['odroczono_do_s']]);
                } elseif ($akcja === 'mg_zaleglosc_umorz') {
                    $przed = ['zalegle' => $r['zalegle']];
                    $po = ['zalegle' => 0];
                    $db->prepare("UPDATE ksiega_zaleglosci SET status = 'umorzona' WHERE rachunek_id = ? AND status = 'otwarta'")->execute([$id]);
                    $db->prepare('UPDATE ksiega_rachunki SET zalegle = 0 WHERE id = ?')->execute([$id]);
                } else {
                    $przed = ['kredyt_limit' => $r['kredyt_limit']];
                    $po = ['kredyt_limit' => (int) $liczba];
                    $db->prepare('UPDATE ksiega_rachunki SET kredyt_limit = ?, kredyt_limit_s = ?, odsetki_do_s = IF(kredyt_limit IS NULL, ?, odsetki_do_s) WHERE id = ?')->execute([(int) $liczba, $t, $t, $id]);
                }
                gosp_mg_zapisz($u, $akcja, 'firma', $fid, $powod, $przed, $po);
                return $po;
            });
            odpowiedz(['ok' => true] + $po);
    }
    blad('Nieznana akcja zakładów.', 404);
}
