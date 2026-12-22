<?php
// ECONOMY 2.0 — KSIĘGA: rachunki, podwójny zapis, linia kredytowa, zaległości, dochody stałe, archiwum, test spójności.
// Projekt: docs/economy2/04_finanse_polityka.md (rozdz. 3, 4 i 6.1). Tabele: api/migracje/170_ksiega.sql.
//
// Zasady:
//   • Każda operacja ma pozycje o sumie 0 i klucz op, który nie może się powtórzyć: ponowienie niczego nie zmienia.
//   • Saldo nigdy nie schodzi poniżej zera. Koszty obowiązkowe biorą kolejno: saldo, linię kredytową, a reszta staje się
//     zaległością, którą spłaca każdy następny wpływ.
//   • Rachunek zawsze najpierw blokujemy (ksiega_zablokuj), dopiero potem czytamy jego saldo, kredyt i zaległości.
//   • Pieniądz powstaje i znika tylko na rachunkach technicznych świata (rynek, tlo, bank, mg, gotowka).
//
// Pozostałe moduły wołają api/bank.php (bank_zmien, bank_obciaz, bank_uznaj…), które kieruje tutaj po otwarciu księgi.
// Plik wczytuje gosp_wymagaj('ksiega'): z bank_ksiega(), z crona i dla akcji z prefiksem ksiega_ i mg_ksiega_.
//
// Akcje:
//   ksiega_wyciag        GET   starsze operacje rachunku: ?firma= (bez niej rachunek własny) &przed=<czas_s>:<id>
//   mg_ksiega_stan       GET   MG: czy księga działa, podaż pieniądza, kredyty, zaległości, emisja i pochłanianie
//   mg_ksiega_test       GET   MG: test spójności T1
//   mg_ksiega_otwarcie   POST  MG: {powod}, przenosi salda, kredyty, dochody i odbiorców z dawnego banku i włącza księgę

declare(strict_types=1);

gosp_wymagaj('gosp_rdzen');

const KSIEGA_SWIAT = ['rynek', 'tlo', 'bank', 'mg', 'gotowka'];
const KSIEGA_LIMIT_SPADEK = 0.1;         // limit kredytu spada najwyżej o tyle na dobę świata
const KSIEGA_ARCHIWUM_PORCJA = 500;

function ksiega_db(): PDO
{
    return polaczenie_bazy();
}

// Wykonuje $fn w transakcji: dołącza do trwającej albo otwiera własną i przy zakleszczeniu próbuje jeszcze dwa razy.
function ksiega_transakcja(callable $fn)
{
    $db = ksiega_db();
    if ($db->inTransaction()) return $fn();
    for ($proba = 1; ; $proba++) {
        $db->beginTransaction();
        try {
            $w = $fn();
            $db->commit();
            return $w;
        } catch (Throwable $e) {
            if ($db->inTransaction()) $db->rollBack();
            // 1213 = zakleszczenie, 1205 = minął czas oczekiwania na blokadę.
            if ($proba < 3 && $e instanceof PDOException && in_array((int) ($e->errorInfo[1] ?? 0), [1213, 1205], true)) continue;
            throw $e;
        }
    }
}

// Zbiorcze operacje kursów i kosztów: jedno okno to godzina świata, a przy szybkim tempie 10 minut realnych
// (tak samo gęsto jak dawne scalanie wpisów).
function ksiega_okno_s(int $najmniej = 3600): int
{
    return max($najmniej, (int) round(min(30 * 86400, zegar_tempo(zegar_swiata()) * 600))); // najwyżej 30 dób (x86400: co 30 s)
}

// ---------- rachunki ----------

// Klucz używany w grze: ID konta gracza albo 'f:' + id firmy.
function ksiega_podmiot(string $klucz): array
{
    return str_starts_with($klucz, 'f:') ? ['firma', substr($klucz, 2)] : ['gracz', $klucz];
}

function ksiega_klucz(string $rodzaj, string $id): string
{
    return ['firma' => 'f:', 'gracz' => ''][$rodzaj] ?? $rodzaj . ':';
}

function ksiega_klucz_podmiotu(array $r): string
{
    return ksiega_klucz((string) $r['podmiot_rodzaj'], (string) $r['podmiot_id']) . $r['podmiot_id'];
}

function ksiega_techniczny(string $nazwa): int
{
    static $id = null;
    if ($id === null) {
        $id = array_map('intval', ksiega_db()->query("SELECT podmiot_id, id FROM ksiega_rachunki WHERE podmiot_rodzaj = 'swiat'")->fetchAll(PDO::FETCH_KEY_PAIR));
    }
    return $id[$nazwa] ?? throw new LogicException('Nie ma rachunku świata: ' . $nazwa);
}

// Rachunek podmiotu; zakłada go przy pierwszym użyciu. $numer: przy otwarciu księgi zostaje dotychczasowy numer.
function ksiega_rachunek(string $rodzaj, string $id, string $nazwa = '', string $numer = ''): array
{
    $db = ksiega_db();
    $pola = 'SELECT id, numer, saldo, zalozono_s FROM ksiega_rachunki WHERE podmiot_rodzaj = ? AND podmiot_id = ?';
    $q = $db->prepare($pola);
    $q->execute([$rodzaj, $id]);
    if ($r = $q->fetch(PDO::FETCH_ASSOC)) return $r;
    gosp_podmiot_zaloz($rodzaj, $id, $nazwa);
    for ($i = 0; $i < 8; $i++) {
        $n = $numer !== '' && $i === 0 ? $numer : sprintf('%04d-%04d-%04d', random_int(1000, 9999), random_int(0, 9999), random_int(0, 9999));
        // IGNORE: zajęty numer (losujemy dalej) albo rachunek założony właśnie przez inne żądanie.
        $db->prepare('INSERT IGNORE INTO ksiega_rachunki (podmiot_rodzaj, podmiot_id, numer, zalozono_s) VALUES (?,?,?,?)')->execute([$rodzaj, $id, $n, czas_teraz()]);
        $q = $db->prepare($pola . ' LOCK IN SHARE MODE'); // bieżący stan, nie obraz z początku transakcji
        $q->execute([$rodzaj, $id]);
        if ($r = $q->fetch(PDO::FETCH_ASSOC)) return $r;
    }
    throw new RuntimeException("Nie udało się założyć rachunku: {$rodzaj}/{$id}");
}

function ksiega_rachunek_klucza(string $klucz, string $nazwa = ''): array
{
    [$rodzaj, $id] = ksiega_podmiot($klucz);
    return ksiega_rachunek($rodzaj, $id, $nazwa);
}

// Blokuje rachunki (zawsze rosnąco po id) i zwraca ich bieżący stan: [id => wiersz].
function ksiega_zablokuj(array $id): array
{
    $id = array_values(array_unique(array_map('intval', $id)));
    if (!$id) return [];
    sort($id);
    $w = [];
    foreach (ksiega_db()->query('SELECT * FROM ksiega_rachunki WHERE id IN (' . implode(',', $id) . ') ORDER BY id FOR UPDATE')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        foreach (['id', 'saldo', 'zalegle', 'kredyt_uzyto', 'kredyt_limit_s', 'odsetki_do_s'] as $k) $r[$k] = (int) $r[$k];
        $r['kredyt_limit'] = $r['kredyt_limit'] === null ? null : (int) $r['kredyt_limit'];
        $r['odsetki_narosle'] = (float) $r['odsetki_narosle'];
        $w[$r['id']] = $r;
    }
    return $w;
}

// ---------- rdzeń: zapis operacji ----------

// $pozycje: [rachunek_id => kwota], suma 0. Zwraca 'ok', 'juz' (ten klucz już był) albo 'srodki' (nic nie zapisano).
// $o: rodzaj, tytul, strona, czas_s, masowa (krótsze przechowywanie), okno (dopisz do operacji o tym samym kluczu),
//     bez_splaty (wpływ nie spłaca zaległości: wypłata z linii na konkretny koszt).
function ksiega_ksieguj(string $op, array $pozycje, array $o): string
{
    $db = ksiega_db();
    $pozycje = array_filter(array_map('intval', $pozycje));
    if (!$db->inTransaction()) throw new LogicException('ksiega_ksieguj() wymaga transakcji.');
    if (count($pozycje) < 2 || array_sum($pozycje) !== 0) throw new LogicException("Operacja {$op} się nie bilansuje.");
    if (strlen($op) > 96 || !preg_match('/^[\x21-\x7e]+$/', $op)) throw new LogicException('Zły klucz operacji: ' . $op);
    ksort($pozycje);
    $techniczne = array_map('ksiega_techniczny', KSIEGA_SWIAT);
    $glowne = array_diff(array_keys($pozycje), $techniczne);
    $stan = ksiega_zablokuj($glowne);
    $okno = !empty($o['okno']);
    if (!$okno) {
        $q = $db->prepare('SELECT 1 FROM ksiega_operacje WHERE op = ?');
        $q->execute([$op]);
        if ($q->fetchColumn()) return 'juz';
    }
    foreach ($glowne as $id) {
        if (!isset($stan[$id])) throw new LogicException("Operacja {$op}: nie ma rachunku {$id}.");
        if ($stan[$id]['saldo'] + $pozycje[$id] < 0) return 'srodki';
    }
    $czas = (int) ($o['czas_s'] ?? czas_teraz());
    $rodzaj = substr((string) ($o['rodzaj'] ?? 'inne'), 0, 24);
    $autor = defined('HOLOLINK_TRYB_CRON') || $okno ? null : (ja()['id'] ?? null);
    $ins = $db->prepare('INSERT INTO ksiega_operacje (op, rodzaj, tytul, strona, czas_s, real_s, masowa, autor_id, zrodlo) VALUES (?,?,?,?,?,?,?,?,?)'
        . ($okno ? ' ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), wpisow = wpisow + 1, czas_s = GREATEST(czas_s, VALUES(czas_s)), real_s = VALUES(real_s)' : ''));
    try {
        $ins->execute([$op, $rodzaj, mb_substr((string) ($o['tytul'] ?? ''), 0, 200), mb_substr((string) ($o['strona'] ?? ''), 0, 120), $czas, time(),
            $okno || !empty($o['masowa']) ? 1 : 0, $autor, mb_substr(defined('HOLOLINK_TRYB_CRON') ? 'cron' : (string) ($_GET['a'] ?? ''), 0, 48)]);
    } catch (PDOException $e) {
        // Ten sam klucz zapisało właśnie równoległe żądanie (np. podwójne kliknięcie): operacja jest już wykonana.
        if ((int) ($e->errorInfo[1] ?? 0) === 1062) return 'juz';
        throw $e;
    }
    $oid = (int) $db->lastInsertId();
    if ($oid <= 0) throw new RuntimeException("Operacja {$op}: brak numeru po zapisie.");
    $wiersze = [];
    foreach ($pozycje as $id => $kwota) $wiersze[] = "({$oid},{$id},{$kwota},{$czas}," . $db->quote($rodzaj) . ')';
    $db->exec('INSERT INTO ksiega_pozycje (operacja_id, rachunek_id, kwota, czas_s, rodzaj) VALUES ' . implode(',', $wiersze)
        . ($okno ? ' ON DUPLICATE KEY UPDATE kwota = kwota + VALUES(kwota), czas_s = GREATEST(czas_s, VALUES(czas_s))' : ''));
    if ($glowne) {
        $przypadki = implode(' ', array_map(fn($id) => "WHEN {$id} THEN {$pozycje[$id]}", $glowne));
        $db->exec("UPDATE ksiega_rachunki SET saldo = saldo + (CASE id {$przypadki} ELSE 0 END) WHERE id IN (" . implode(',', $glowne) . ')');
    }
    if (empty($o['bez_splaty'])) foreach ($glowne as $id) if ($pozycje[$id] > 0 && $stan[$id]['zalegle'] > 0) ksiega_splac_zaleglosci($id);
    return 'ok';
}

function ksiega_op_losowa(string $prefiks = 'x'): string
{
    return $prefiks . ':' . bin2hex(random_bytes(12));
}

// Jednorazowy znacznik formularza (nonce): podwójne kliknięcie albo ponowienie po zerwanym łączu to jedna operacja.
function ksiega_op_formularza(string $prefiks, string $klucz): ?string
{
    $n = wejscie()['nonce'] ?? null;
    return is_string($n) && preg_match('/^[a-zA-Z0-9-]{8,40}$/', $n) ? "{$prefiks}:{$klucz}:{$n}" : null;
}

// ---------- linia kredytowa ----------

// Dolicza odsetki od ostatniej chwili do teraz. Wołać przed każdą zmianą wykorzystania, na zablokowanym rachunku.
function ksiega_odsetki_nalicz(array &$r): void
{
    $t = czas_teraz();
    $dt = max(0, $t - $r['odsetki_do_s']);
    if ($r['odsetki_do_s'] > 0) $r['odsetki_narosle'] += ksiega_odsetki_doba($r['kredyt_uzyto']) * $dt / 86400;
    $r['odsetki_do_s'] = max($t, $r['odsetki_do_s']);
}

function ksiega_odsetki_doba(int $uzyto): float
{
    return $uzyto * gosp_oplata('kredyt_stopa', 0.04) / TTD_DNI_ROKU;
}

function ksiega_kredyt_zapisz(array $r): void
{
    ksiega_db()->prepare('UPDATE ksiega_rachunki SET kredyt_limit = ?, kredyt_limit_s = ?, kredyt_uzyto = ?, odsetki_narosle = ?, odsetki_do_s = ? WHERE id = ?')
        ->execute([$r['kredyt_limit'], $r['kredyt_limit_s'], $r['kredyt_uzyto'], number_format($r['odsetki_narosle'], 6, '.', ''), $r['odsetki_do_s'], $r['id']]);
}

// Limit z majątku firmy: 1 mln + połowa wartości odkupu własnej floty, najwyżej 50 mln (wartości w gosp_oplaty_slownik).
function ksiega_limit_wylicz(string $fid): int
{
    $majatek = 0;
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
        if ((string) $f['id'] !== $fid) continue;
        foreach ($f['dane']['flota'] ?? [] as $s) {
            if (isset(ttd_klasy()[$s['klasa'] ?? '']) && !ttd_najety((string) ($s['id'] ?? ''))) $majatek += ttd_cena_skupu((string) $s['klasa']);
        }
    }
    // Zakłady firmy po cenie odkupu: wyczerpana kopalnia nie jest już zabezpieczeniem.
    if (tabela_sql_dostepna('gosp_zaklady_historia')) { gosp_wymagaj('rynek'); gosp_wymagaj('zaklady_silnik'); $majatek += zak_majatek($fid); }
    $min = gosp_oplata('limit_kredytu_min', 1e6);
    return (int) round(min(gosp_oplata('limit_kredytu_max', 5e7), max($min, $min + gosp_oplata('limit_kredytu_wsp', 0.5) * $majatek)));
}

// Odświeża limit najwyżej raz na dobę świata; spadek majątku obniża go stopniowo. Rachunek musi być zablokowany.
function ksiega_limit_odswiez(array &$r): void
{
    if ($r['kredyt_limit'] === null || $r['podmiot_rodzaj'] !== 'firma') return;
    $dni = (czas_teraz() - $r['kredyt_limit_s']) / 86400;
    if ($dni < 1 && $r['kredyt_limit_s'] > 0) return;
    $nowy = ksiega_limit_wylicz((string) $r['podmiot_id']);
    $spadek = gosp_oplata('limit_kredytu_spadek', KSIEGA_LIMIT_SPADEK);
    $r['kredyt_limit'] = max($nowy, (int) round($r['kredyt_limit'] * (1 - $spadek) ** min(365, max(0, $dni))));
    $r['kredyt_limit_s'] = czas_teraz();
    ksiega_kredyt_zapisz($r);
}

// Ile można jeszcze pobrać z linii. Z otwartą zaległością nic.
function ksiega_wolny_limit(array $r): int
{
    if ($r['kredyt_limit'] === null || (int) $r['zalegle'] > 0) return 0;
    return max(0, (int) $r['kredyt_limit'] - (int) $r['kredyt_uzyto']);
}

// Wypłata z linii na zablokowany rachunek ($r dostaje nowy stan). $o: okno i klucz op dla wypłat automatycznych.
function ksiega_kredyt_pobierz(array &$r, int $kwota, array $o = []): void
{
    ksiega_odsetki_nalicz($r);
    $wynik = ksiega_ksieguj($o['op'] ?? ksiega_op_losowa('kr'), [$r['id'] => $kwota, ksiega_techniczny('bank') => -$kwota],
        $o + ['rodzaj' => 'kredyt', 'strona' => 'Bank Galaktyczny', 'tytul' => 'Kredyt: automatyczna wypłata z linii', 'bez_splaty' => true]);
    if ($wynik !== 'ok') throw new RuntimeException('Wypłata kredytu: ' . $wynik);
    $r['kredyt_uzyto'] += $kwota;
    $r['saldo'] += $kwota;
    ksiega_kredyt_zapisz($r);
}

// Linia kredytowa firmy z pierwszą wypłatą ($kwota = 0: sama linia). Powtórka nic nie robi.
function ksiega_kredyt_otworz(string $klucz, string $nazwa, int $kwota): void
{
    ksiega_transakcja(function () use ($klucz, $nazwa, $kwota) {
        $id = (int) ksiega_rachunek_klucza($klucz, $nazwa)['id'];
        $r = ksiega_zablokuj([$id])[$id];
        if ($r['kredyt_limit'] !== null) return;
        $r['kredyt_limit'] = max($kwota, ksiega_limit_wylicz(ksiega_podmiot($klucz)[1]));
        $r['kredyt_limit_s'] = $r['odsetki_do_s'] = czas_teraz();
        if ($kwota > 0) ksiega_kredyt_pobierz($r, $kwota, ['op' => "kr:start:{$id}", 'tytul' => 'Kredyt startowy firmy']);
        else ksiega_kredyt_zapisz($r);
    });
}

// Ręczne pożyczenie (+) albo spłata (−). Zwraca null albo powód odmowy.
function ksiega_kredyt_zmien(string $klucz, int $zmiana, string $nazwa = ''): ?string
{
    return ksiega_transakcja(function () use ($klucz, $zmiana, $nazwa) {
        $id = (int) ksiega_rachunek_klucza($klucz, $nazwa)['id'];
        $r = ksiega_zablokuj([$id])[$id];
        $kr = fn(int $n) => number_format($n, 0, ',', ' ') . ' kr';
        if ($r['kredyt_limit'] === null) return 'Ta firma nie ma linii kredytowej.';
        if ($zmiana > 0) {
            ksiega_limit_odswiez($r);
            if ($r['zalegle'] > 0) return 'Najpierw spłać zaległości (' . $kr($r['zalegle']) . '). Spłaca je każdy wpływ na rachunek.';
            if (ksiega_wolny_limit($r) < $zmiana) return 'Bank nie pożyczy więcej: limit to ' . $kr($r['kredyt_limit']) . '.';
            ksiega_kredyt_pobierz($r, $zmiana, ['tytul' => 'Kredyt: wypłata transzy']);
            return null;
        }
        $kwota = -$zmiana;
        if ($kwota > $r['kredyt_uzyto']) return 'Nie możesz spłacić więcej, niż wynosi kredyt.';
        ksiega_odsetki_nalicz($r);
        $w = ksiega_ksieguj(ksiega_op_losowa('sp'), [$id => -$kwota, ksiega_techniczny('bank') => $kwota],
            ['rodzaj' => 'splata', 'strona' => 'Bank Galaktyczny', 'tytul' => 'Kredyt: spłata']);
        if ($w !== 'ok') return 'Na rachunku firmy brakuje środków na spłatę.';
        $r['kredyt_uzyto'] -= $kwota;
        ksiega_kredyt_zapisz($r);
        return null;
    });
}

// ---------- obciążenia, wpływy, koszty ----------

// Wypłata na rachunek techniczny świata (zakup, usługa, gotówka). $o: swiat, rodzaj, op, tryb 'zakup' (może sięgnąć po kredyt).
function ksiega_obciaz(string $klucz, int $kwota, string $strona, string $tytul, string $nazwa, array $o = []): string
{
    if ($kwota < 0) throw new LogicException('Ujemna kwota obciążenia.');
    return ksiega_transakcja(function () use ($klucz, $kwota, $strona, $tytul, $nazwa, $o) {
        $id = (int) ksiega_rachunek_klucza($klucz, $nazwa)['id'];
        if ($kwota === 0) return 'ok';
        $r = ksiega_zablokuj([$id])[$id];
        $brak = $kwota - $r['saldo'];
        if ($brak > 0) {
            if (($o['tryb'] ?? '') !== 'zakup') return 'srodki';
            ksiega_limit_odswiez($r);
            if (ksiega_wolny_limit($r) < $brak) return 'srodki';
            ksiega_kredyt_pobierz($r, $brak);
        }
        $w = ksiega_ksieguj($o['op'] ?? ksiega_op_losowa(), [$id => -$kwota, ksiega_techniczny($o['swiat'] ?? 'tlo') => $kwota],
            ['rodzaj' => $o['rodzaj'] ?? 'uslugi', 'strona' => $strona, 'tytul' => $tytul]);
        return $w === 'juz' ? 'ok' : $w;
    });
}

function ksiega_uznaj(string $klucz, int $kwota, string $strona, string $tytul, string $nazwa, array $o = []): void
{
    if ($kwota < 0) throw new LogicException('Ujemna kwota wpływu.');
    ksiega_transakcja(function () use ($klucz, $kwota, $strona, $tytul, $nazwa, $o) {
        $id = (int) ksiega_rachunek_klucza($klucz, $nazwa)['id'];
        if ($kwota > 0) ksiega_ksieguj($o['op'] ?? ksiega_op_losowa(), [$id => $kwota, ksiega_techniczny($o['swiat'] ?? 'tlo') => -$kwota],
            ['rodzaj' => $o['rodzaj'] ?? 'wplyw', 'strona' => $strona, 'tytul' => $tytul] + $o);
    });
}

// Przelew między rachunkami gry: tylko z salda, nigdy z kredytu. 'ok' | 'srodki' | 'zaleglosc'.
function ksiega_przelew(string $od, string $do, int $kwota, string $tytul, array $nazwy, ?string $op = null): string
{
    if ($kwota <= 0) throw new LogicException('Kwota przelewu musi być dodatnia.');
    return ksiega_transakcja(function () use ($od, $do, $kwota, $tytul, $nazwy, $op) {
        $a = (int) ksiega_rachunek_klucza($od, (string) ($nazwy[$od] ?? ''))['id'];
        $b = (int) ksiega_rachunek_klucza($do, (string) ($nazwy[$do] ?? ''))['id'];
        if (ksiega_zablokuj([$a, $b])[$a]['zalegle'] > 0) return 'zaleglosc';
        $w = ksiega_ksieguj($op ?? ksiega_op_losowa('prz'), [$a => -$kwota, $b => $kwota], ['rodzaj' => 'przelew', 'tytul' => $tytul]);
        return $w === 'juz' ? 'ok' : $w;
    });
}

// Koszt obowiązkowy: saldo → linia kredytowa → zaległość. Wierzyciel dostaje tylko to, co zapłacono.
function ksiega_koszt(int $id, int $kwota, string $swiat, array $o, ?string $op = null): void
{
    if ($kwota <= 0) return;
    $r = ksiega_zablokuj([$id])[$id];
    $wierzyciel = ksiega_techniczny($swiat);
    $brak = max(0, $kwota - $r['saldo']);
    if ($brak > 0) {
        ksiega_limit_odswiez($r);
        $linia = min($brak, ksiega_wolny_limit($r));
        if ($linia > 0) {
            $okno = intdiv(czas_teraz(), ksiega_okno_s()) * ksiega_okno_s();
            ksiega_kredyt_pobierz($r, $linia, ['op' => "w:kredyt:{$id}:{$okno}", 'okno' => true]);
        }
        $brak -= $linia;
    }
    $placi = $kwota - $brak;
    if ($placi > 0) {
        $w = ksiega_ksieguj($op ?? ksiega_op_losowa(), [$id => -$placi, $wierzyciel => $placi], $o);
        if ($w === 'juz') return;
        if ($w !== 'ok') throw new RuntimeException('Koszt: ' . $w);
    }
    if ($brak > 0) {
        // Niedopłaty z jednego okresu (10 dób świata, najmniej doba realna) to jeden wiersz.
        $okres = max(864000, (int) round(zegar_tempo(zegar_swiata()) * 86400));
        $db = ksiega_db();
        $db->prepare("INSERT INTO ksiega_zaleglosci (rachunek_id, wierzyciel_id, okres_s, strona, kwota, powstala_s) VALUES (?,?,?,?,?,?)
            ON DUPLICATE KEY UPDATE kwota = kwota + VALUES(kwota), powstala_s = IF(status = 'otwarta', powstala_s, VALUES(powstala_s)), status = 'otwarta'")
            ->execute([$id, $wierzyciel, intdiv(czas_teraz(), $okres) * $okres, mb_substr((string) ($o['strona'] ?? ''), 0, 120), $brak, czas_teraz()]);
        $db->prepare('UPDATE ksiega_rachunki SET zalegle = zalegle + ? WHERE id = ?')->execute([$brak, $id]);
    }
}

// Po wpływie: spłata zaległości od najstarszej, z całego salda. Rachunek jest już zablokowany.
function ksiega_splac_zaleglosci(int $id): void
{
    $db = ksiega_db();
    $saldo = ksiega_zablokuj([$id])[$id]['saldo'];
    if ($saldo <= 0) return;
    $q = $db->prepare("SELECT * FROM ksiega_zaleglosci WHERE rachunek_id = ? AND status = 'otwarta' ORDER BY powstala_s, id FOR UPDATE");
    $q->execute([$id]);
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $z) {
        $k = min($saldo, (int) $z['kwota'] - (int) $z['splacono']);
        if ($k <= 0) break;
        $w = ksiega_ksieguj(ksiega_op_losowa('zal'), [$id => -$k, (int) $z['wierzyciel_id'] => $k],
            ['rodzaj' => 'zaleglosc', 'strona' => (string) $z['strona'], 'tytul' => 'Spłata zaległości', 'masowa' => true]);
        if ($w !== 'ok') throw new RuntimeException('Spłata zaległości: ' . $w);
        // Status przed kwotą: MySQL liczy SET od lewej i czytałby już zmienione splacono.
        $db->prepare("UPDATE ksiega_zaleglosci SET status = IF(splacono + ? >= kwota, 'splacona', status), splacono = splacono + ? WHERE id = ?")->execute([$k, $k, (int) $z['id']]);
        $db->prepare('UPDATE ksiega_rachunki SET zalegle = GREATEST(0, zalegle - ?) WHERE id = ?')->execute([$k, $id]);
        $saldo -= $k;
        if ($saldo <= 0) break;
    }
}

// ---------- transport ----------

// Rozliczenia firm z ttd_rozlicz(): $ksiegi = klucz => [[kwota, strona, tytuł, scalaj?], …], $odsetki = klucze firm, którym
// minęła doba. Wpływy idą przed kosztami, żeby zakup ładunku pokryła sprzedaż z tego samego rozliczenia, a nie kredyt.
// Zwraca firmy, którym właśnie powstała zaległość: klucz => kwota.
function ksiega_transport(array $ksiegi, array $odsetki, array $nazwy): array
{
    $nowe = [];
    $klucze = array_map('strval', array_unique([...array_keys($ksiegi), ...$odsetki]));
    $idy = [];
    foreach ($klucze as $k) $idy[$k] = (int) ksiega_rachunek_klucza($k, (string) ($nazwy[$k] ?? ''))['id'];
    asort($idy);
    $stan = ksiega_zablokuj($idy);
    $okno = intdiv(czas_teraz(), ksiega_okno_s()) * ksiega_okno_s();
    $szybko = zegar_tempo(zegar_swiata()) > 600; // przy dużym tempie nawet przelewy za fracht idą zbiorczo
    foreach ($idy as $klucz => $id) {
        $lista = $ksiegi[$klucz] ?? [];
        usort($lista, fn($a, $b) => ($b[0] > 0) <=> ($a[0] > 0));
        foreach ($lista as $w) {
            [$kwota, $strona, $tytul] = $w;
            $scalaj = ($w[3] ?? true) || $szybko;
            $fracht = str_starts_with($tytul, 'Fracht ');
            $kontrakt = str_starts_with($tytul, 'Kontrakt Imperialny ');
            // Tytuł operacji zbiorczej bez liczby kursów i dat: „Zakup ładunku (3 kursów): A → B” → „Zakup ładunku: A → B”.
            $ogolny = trim((string) preg_replace('/\s*\([^)]*\)/u', '', $fracht || $kontrakt ? explode(':', $tytul)[0] : $tytul));
            [$swiat, $rodzaj] = match (true) {
                $fracht => ['rynek', 'fracht'],
                $kontrakt => ['tlo', 'kontrakt'],
                str_starts_with($tytul, 'Zakup ładunku') => ['rynek', 'ladunek'],
                str_starts_with($tytul, 'Sprzedaż ładunku') => ['rynek', 'sprzedaz'],
                $strona === 'Doki i załogi' || $strona === 'Magazyny' => ['tlo', 'utrzymanie'],
                $strona === 'Kapitanowie' => ['tlo', 'pensje'],
                default => ['tlo', $kwota > 0 ? 'wplyw' : 'uslugi'],
            };
            $op = $scalaj ? 'w:' . substr(md5($strona . '|' . $ogolny . '|' . ($kwota > 0 ? '+' : '-')), 0, 12) . ":{$id}:{$okno}" : ksiega_op_losowa('fr');
            $o = ['rodzaj' => $rodzaj, 'strona' => $strona, 'tytul' => $scalaj ? $ogolny : $tytul, 'masowa' => true, 'okno' => $scalaj];
            if ($kwota > 0) ksiega_ksieguj($op, [$id => $kwota, ksiega_techniczny($swiat) => -$kwota], $o);
            else ksiega_koszt($id, -$kwota, $swiat, $o, $op);
        }
        if (in_array($klucz, $odsetki, true)) {
            $r = ksiega_zablokuj([$id])[$id];
            ksiega_odsetki_nalicz($r);
            $calosc = (int) floor($r['odsetki_narosle']);
            $r['odsetki_narosle'] -= $calosc; // ułamek zostaje na następny raz
            ksiega_kredyt_zapisz($r);
            ksiega_koszt($id, $calosc, 'bank', ['rodzaj' => 'odsetki', 'strona' => 'Bank Galaktyczny', 'tytul' => 'Odsetki od kredytu', 'okno' => true], "w:odsetki:{$id}:{$okno}");
        }
        $zalegle = ksiega_zablokuj([$id])[$id]['zalegle'];
        if ($zalegle > 0 && $stan[$id]['zalegle'] === 0) $nowe[$klucz] = $zalegle;
    }
    return $nowe;
}

// ---------- NPC ----------

// Rachunki spółek NPC i kapitanów-armatorów (npc:<symbol>, npc:k:<nr>). Krok floty świata (api/ttd_swiat.php) liczy w polu
// „kasa” swojego dokumentu; raz na dobę świata (najczęściej co 10 minut realnych) jedna operacja wyrównuje rachunki do kasy.
// Druga strona to gospodarka tła: dochód spółek, zysk z kursów, zakupy statków.
function ksiega_npc_uzgodnij(): void
{
    $d = ttd_swiat();
    if (!$d) return;
    $okno = ksiega_okno_s(86400);
    $op = 'npc:' . intdiv(czas_teraz(), $okno) * $okno;
    $q = ksiega_db()->prepare('SELECT 1 FROM ksiega_operacje WHERE op = ?');
    $q->execute([$op]);
    if ($q->fetchColumn()) return;
    ksiega_transakcja(function () use ($d, $op) {
        $db = ksiega_db();
        $wczytaj = fn() => $db->query("SELECT podmiot_id, id, saldo FROM ksiega_rachunki WHERE podmiot_rodzaj = 'npc' ORDER BY id")->fetchAll(PDO::FETCH_UNIQUE | PDO::FETCH_ASSOC);
        $jest = $wczytaj();
        $pierwszy = !$jest;
        $instr = firmy_npc_instrumenty();
        foreach ($d['wl'] as $k => $w) {
            if (!isset($jest[$k])) ksiega_rachunek('npc', (string) $k, (string) ($w['imie'] ?? $instr[$k]['nazwa'] ?? $k));
        }
        $jest = $wczytaj();
        $stan = ksiega_zablokuj(array_column($jest, 'id'));
        $pozycje = [];
        foreach ($jest as $k => $r) {
            $id = (int) $r['id'];
            $pozycje[$id] = max(0, (int) ($d['wl'][$k]['kasa'] ?? 0)) - $stan[$id]['saldo'];
        }
        $pozycje = array_filter($pozycje);
        if (!$pozycje) return;
        $strona = ksiega_techniczny($pierwszy ? 'mg' : 'tlo');
        $pozycje[$strona] = -array_sum($pozycje);
        if ($pozycje[$strona] === 0) unset($pozycje[$strona]);
        ksiega_ksieguj($op, $pozycje, ['rodzaj' => $pierwszy ? 'otwarcie' : 'npc', 'strona' => 'Gospodarka tła',
            'tytul' => $pierwszy ? 'Kasy NPC: otwarcie rachunków' : 'NPC: dochód i kursy minus zakupy', 'masowa' => true]);
    });
}

// ---------- dochody stałe ----------

// Termin wypłaty: dzień $dzien miesiąca $miesiac (RRRR-MM), północ.
function ksiega_termin(string $miesiac, int $dzien): int
{
    return DateTimeImmutable::createFromFormat('!Y-m-d', sprintf('%s-%02d', $miesiac, max(1, min(28, $dzien))))->getTimestamp();
}

// Wypłaca zaległe dochody stałe (najwyżej 24 miesiące naraz na pozycję). Zwraca liczbę wypłat.
function ksiega_dochody_wyplac(): int
{
    $t = czas_teraz();
    $zalegle = ksiega_db()->query('SELECT id FROM ksiega_dochody_stale WHERE nastepna_s <= ' . $t . ' ORDER BY nastepna_s LIMIT 200')->fetchAll(PDO::FETCH_COLUMN);
    if (!$zalegle) return 0;
    $sa = bank_wlasciciele();
    $n = 0;
    foreach ($zalegle as $did) {
        $n += ksiega_transakcja(function () use ($did, $t, $sa) {
            $q = ksiega_db()->prepare('SELECT d.*, r.podmiot_rodzaj, r.podmiot_id FROM ksiega_dochody_stale d JOIN ksiega_rachunki r ON r.id = d.rachunek_id WHERE d.id = ? FOR UPDATE');
            $q->execute([$did]);
            $d = $q->fetch(PDO::FETCH_ASSOC);
            if (!$d || !isset($sa[ksiega_klucz_podmiotu($d)])) return 0; // usunięty dochód albo konto
            $termin = (int) $d['nastepna_s'];
            $id = (int) $d['rachunek_id'];
            $kwota = (int) $d['kwota'];
            for ($i = 0; $i < 24 && $termin <= $t; $i++) {
                $o = ['rodzaj' => 'dochod', 'strona' => $d['zrodlo'] !== '' ? $d['zrodlo'] : 'Wpłata cykliczna', 'tytul' => $d['tytul'], 'czas_s' => $termin];
                $op = "doch:{$d['id']}:{$termin}";
                if ($kwota > 0) ksiega_ksieguj($op, [$id => $kwota, ksiega_techniczny('mg') => -$kwota], $o);
                else ksiega_koszt($id, -$kwota, 'mg', $o, $op);
                $termin = ksiega_termin(date('Y-m', strtotime('first day of next month', $termin)), (int) $d['dzien']);
            }
            ksiega_db()->prepare('UPDATE ksiega_dochody_stale SET nastepna_s = ? WHERE id = ?')->execute([$termin, $d['id']]);
            return $i;
        });
    }
    return $n;
}

// Lista dla panelu MG w dawnym kształcie („ostatnio” = miesiąc ostatniej wypłaty).
function ksiega_dochody_lista(): array
{
    $w = ksiega_db()->query('SELECT d.*, r.podmiot_rodzaj, r.podmiot_id FROM ksiega_dochody_stale d JOIN ksiega_rachunki r ON r.id = d.rachunek_id ORDER BY d.nastepna_s, d.id')->fetchAll(PDO::FETCH_ASSOC);
    return array_map(fn($d) => ['id' => $d['id'], 'uid' => ksiega_klucz_podmiotu($d), 'kwota' => (int) $d['kwota'], 'dzien' => (int) $d['dzien'],
        'zrodlo' => $d['zrodlo'], 'tytul' => $d['tytul'], 'ostatnio' => date('Y-m', strtotime('first day of last month', (int) $d['nastepna_s']))], $w);
}

function ksiega_dochod_zapisz(string $did, array $d): void
{
    ksiega_transakcja(function () use ($did, $d) {
        $db = ksiega_db();
        $rach = (int) ksiega_rachunek_klucza($d['uid'], (string) (bank_wlasciciele()[$d['uid']] ?? ''))['id'];
        $q = $db->prepare('SELECT nastepna_s FROM ksiega_dochody_stale WHERE id = ? FOR UPDATE');
        $q->execute([$did]);
        $jest = $did !== '' ? $q->fetchColumn() : false;
        if ($jest !== false) {
            $db->prepare('UPDATE ksiega_dochody_stale SET rachunek_id = ?, kwota = ?, dzien = ?, zrodlo = ?, tytul = ?, nastepna_s = ? WHERE id = ?')
                ->execute([$rach, $d['kwota'], $d['dzien'], $d['zrodlo'], $d['tytul'], ksiega_termin(date('Y-m', (int) $jest), $d['dzien']), $did]);
            return;
        }
        // Nowy: pierwsza wypłata w najbliższym takim dniu, dzisiejszy liczy się jako miniony.
        $t = czas_teraz();
        $termin = ksiega_termin(date('Y-m', $t), $d['dzien']);
        if ($termin <= $t) $termin = ksiega_termin(date('Y-m', strtotime('first day of next month', $t)), $d['dzien']);
        $db->prepare('INSERT INTO ksiega_dochody_stale (id, rachunek_id, kwota, dzien, zrodlo, tytul, nastepna_s) VALUES (?,?,?,?,?,?,?)')
            ->execute([id(), $rach, $d['kwota'], $d['dzien'], $d['zrodlo'], $d['tytul'], $termin]);
    });
}

// ---------- odczyty ----------

// Operacje w kształcie dawnego banku (od, do, kwota, tytul, czas, typ), żeby aplikacje i moduły czytały je bez zmian.
// $nazwy: bieżące nazwy właścicieli; podmiot spoza listy (NPC, usunięte konto) ma nazwę z rejestru podmiotów.
function ksiega_ksztalt(array $o, ?array $z, ?array $na, array $nazwy): array
{
    $strona = fn(?array $r) => $r === null ? [null, (string) $o['strona'], '']
        : [ksiega_klucz_podmiotu($r), (string) ($nazwy[ksiega_klucz_podmiotu($r)] ?? $r['nazwa']), (string) $r['numer']];
    [$od, $odNazwa, $odNumer] = $strona($z);
    [$do, $doNazwa, $doNumer] = $strona($na);
    return [
        'id' => (string) $o['id'], 'czas' => date('c', (int) $o['czas_s']), 'rodzaj' => $o['rodzaj'],
        'typ' => in_array($o['rodzaj'], ['przelew', 'dochod', 'korekta'], true) ? $o['rodzaj'] : ($na !== null ? 'wplata' : 'wyplata'),
        'od' => $od, 'od_nazwa' => $odNazwa, 'od_numer' => $odNumer, 'do' => $do, 'do_nazwa' => $doNazwa, 'do_numer' => $doNumer,
        'kwota' => abs((int) $o['kwota']),
        'tytul' => $o['tytul'] . ((int) $o['wpisow'] > 1 ? " (zbiorczo: {$o['wpisow']} rozliczeń)" : ''),
    ];
}

// Pozycje rachunków gry (bez technicznych) w podanych operacjach: [operacja_id => [wiersz, …]].
function ksiega_strony(array $operacje): array
{
    $w = [];
    if (!$operacje) return $w;
    $q = ksiega_db()->query("SELECT p.operacja_id, p.rachunek_id, p.kwota, r.podmiot_rodzaj, r.podmiot_id, r.numer, g.nazwa FROM ksiega_pozycje p
        JOIN ksiega_rachunki r ON r.id = p.rachunek_id JOIN gosp_podmioty g ON g.rodzaj = r.podmiot_rodzaj AND g.id = r.podmiot_id
        WHERE r.rodzaj = 'glowny' AND p.operacja_id IN (" . implode(',', array_map('intval', $operacje)) . ')');
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $w[(int) $r['operacja_id']][] = $r;
    return $w;
}

// Operacje jednego rachunku od najnowszej. $przed = "<czas_s>:<id pozycji>" (następna strona), $od_s: nie starsze niż.
function ksiega_ruchy(string $klucz, int $ile, ?int $od_s = null, string $przed = ''): array
{
    [$rodzaj, $id] = ksiega_podmiot($klucz);
    $db = ksiega_db();
    $q = $db->prepare('SELECT id FROM ksiega_rachunki WHERE podmiot_rodzaj = ? AND podmiot_id = ?');
    $q->execute([$rodzaj, $id]);
    $rach = (int) $q->fetchColumn();
    if (!$rach) return [];
    $war = '';
    if ($od_s !== null) $war .= " AND p.czas_s >= {$od_s}";
    if (preg_match('/^(-?\d+):(\d+)$/', $przed, $m)) {
        $c = (int) $m[1];
        $war .= " AND p.czas_s <= {$c} AND (p.czas_s < {$c} OR p.id < " . (int) $m[2] . ')';
    }
    $lista = $db->query("SELECT p.id AS pid, p.kwota, o.id, p.czas_s, o.rodzaj, o.tytul, o.strona, o.wpisow FROM ksiega_pozycje p JOIN ksiega_operacje o ON o.id = p.operacja_id
        WHERE p.rachunek_id = {$rach}{$war} ORDER BY p.czas_s DESC, p.id DESC LIMIT " . max(1, $ile))->fetchAll(PDO::FETCH_ASSOC);
    $strony = ksiega_strony(array_column($lista, 'id'));
    $nazwy = bank_wlasciciele();
    $w = [];
    foreach ($lista as $o) {
        $ja = $druga = null;
        $wplyw = (int) $o['kwota'] > 0;
        foreach ($strony[(int) $o['id']] ?? [] as $r) {
            if ((int) $r['rachunek_id'] === $rach) $ja = $r;
            elseif (((int) $r['kwota'] > 0) !== $wplyw) $druga ??= $r;
        }
        $w[] = ksiega_ksztalt($o, $wplyw ? $druga : $ja, $wplyw ? $ja : $druga, $nazwy)
            + ['kierunek' => $wplyw ? 'wplyw' : 'wyplyw', 'strona_po' => $o['czas_s'] . ':' . $o['pid']];
    }
    return $w;
}

// Ostatnie operacje wszystkich rachunków gry (panel MG); bez zbiorczych operacji NPC.
function ksiega_ostatnie(int $ile): array
{
    $lista = ksiega_db()->query("SELECT id, czas_s, rodzaj, tytul, strona, wpisow FROM ksiega_operacje WHERE op NOT LIKE 'npc:%' ORDER BY id DESC LIMIT {$ile}")->fetchAll(PDO::FETCH_ASSOC);
    $strony = ksiega_strony(array_column($lista, 'id'));
    $nazwy = bank_wlasciciele();
    $w = [];
    foreach ($lista as $o) {
        $z = $na = null;
        foreach ($strony[(int) $o['id']] ?? [] as $r) if ((int) $r['kwota'] < 0) $z ??= $r; else $na ??= $r;
        if ($z || $na) $w[] = ksiega_ksztalt($o + ['kwota' => ($na ?? $z)['kwota']], $z, $na, $nazwy);
    }
    return $w;
}

// Rachunki graczy i firm: klucz => numer, saldo, kredyt, limit, zalegle. $klucze = null: wszystkie.
function ksiega_konta(?array $klucze = null): array
{
    $war = "podmiot_rodzaj IN ('gracz','firma')";
    $par = [];
    if ($klucze !== null) {
        if (!$klucze) return [];
        $war = implode(' OR ', array_fill(0, count($klucze), '(podmiot_rodzaj = ? AND podmiot_id = ?)'));
        foreach ($klucze as $k) array_push($par, ...ksiega_podmiot((string) $k));
    }
    $q = ksiega_db()->prepare("SELECT podmiot_rodzaj, podmiot_id, numer, saldo, zalegle, kredyt_limit, kredyt_uzyto FROM ksiega_rachunki WHERE {$war}");
    $q->execute($par);
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $w[ksiega_klucz_podmiotu($r)] = ['numer' => $r['numer'], 'saldo' => (int) $r['saldo'], 'zalegle' => (int) $r['zalegle'], 'kredyt' => (int) $r['kredyt_uzyto'],
            'limit' => $r['kredyt_limit'] === null ? null : (int) $r['kredyt_limit'], 'srodki' => (int) $r['saldo'] + ksiega_wolny_limit($r)];
    }
    return $w;
}

function ksiega_klucz_po_numerze(string $numer): ?string
{
    $q = ksiega_db()->prepare("SELECT podmiot_rodzaj, podmiot_id FROM ksiega_rachunki WHERE numer = ? AND podmiot_rodzaj IN ('gracz','firma')");
    $q->execute([$numer]);
    $r = $q->fetch(PDO::FETCH_ASSOC);
    return $r ? ksiega_klucz_podmiotu($r) : null;
}

function ksiega_odbiorcy(string $klucz): array
{
    $q = ksiega_db()->prepare('SELECT o.numer, o.nazwa FROM ksiega_odbiorcy o JOIN ksiega_rachunki r ON r.id = o.rachunek_id WHERE r.podmiot_rodzaj = ? AND r.podmiot_id = ?');
    $q->execute(ksiega_podmiot($klucz));
    return $q->fetchAll(PDO::FETCH_ASSOC);
}

function ksiega_odbiorca(string $klucz, string $numer, ?string $nazwa): void
{
    $id = (int) ksiega_rachunek_klucza($klucz, (string) (bank_wlasciciele()[$klucz] ?? ''))['id'];
    if ($nazwa === null) ksiega_db()->prepare('DELETE FROM ksiega_odbiorcy WHERE rachunek_id = ? AND numer = ?')->execute([$id, $numer]);
    else ksiega_db()->prepare('INSERT INTO ksiega_odbiorcy (rachunek_id, numer, nazwa) VALUES (?,?,?) ON DUPLICATE KEY UPDATE nazwa = VALUES(nazwa)')->execute([$id, $numer, mb_substr($nazwa, 0, 60)]);
}

// Wydatki firmy do wykresu finansów, zsumowane w okresach od $od: [[nr okresu, 'flota' | 'odsetki' | 'inwestycje', kwota], …].
function ksiega_wydatki_firmy(string $klucz, int $od, int $do, int $dlugosc): array
{
    $q = ksiega_db()->prepare("SELECT FLOOR((p.czas_s - {$od}) / {$dlugosc}) AS i, p.rodzaj, o.strona, -SUM(p.kwota) AS kwota
        FROM ksiega_rachunki r JOIN ksiega_pozycje p ON p.rachunek_id = r.id AND p.czas_s >= {$od} AND p.czas_s < {$do} JOIN ksiega_operacje o ON o.id = p.operacja_id
        WHERE r.podmiot_rodzaj = ? AND r.podmiot_id = ? AND p.kwota < 0 AND p.rodzaj IN ('utrzymanie','pensje','odsetki','zaleglosc','inwestycja')
        GROUP BY FLOOR((p.czas_s - {$od}) / {$dlugosc}), p.rodzaj, o.strona");
    $q->execute(ksiega_podmiot($klucz));
    $w = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $w[] = [(int) $r['i'], $r['rodzaj'] === 'inwestycja' ? 'inwestycje' : ($r['strona'] === 'Bank Galaktyczny' ? 'odsetki' : 'flota'), (int) $r['kwota']];
    }
    return $w;
}

// Wpłata albo obciążenie przez MG, razem z wpisem w dzienniku działań. 'srodki': obciążenie większe niż saldo.
function ksiega_korekta(array $mg, string $klucz, int $kwota, string $strona, string $tytul, string $nazwa, string $powod): string
{
    return ksiega_transakcja(function () use ($mg, $klucz, $kwota, $strona, $tytul, $nazwa, $powod) {
        $id = (int) ksiega_rachunek_klucza($klucz, $nazwa)['id'];
        $przed = ksiega_zablokuj([$id])[$id];
        $op = ksiega_op_losowa('mg');
        $w = ksiega_ksieguj($op, [$id => $kwota, ksiega_techniczny('mg') => -$kwota], ['rodzaj' => 'korekta', 'strona' => $strona, 'tytul' => $tytul]);
        if ($w !== 'ok') return $w;
        $po = ksiega_zablokuj([$id])[$id];
        $pola = fn(array $r) => ['saldo' => $r['saldo'], 'zalegle' => $r['zalegle']];
        gosp_mg_zapisz($mg, 'mg_bank_korekta', 'rachunek', $klucz, $powod, $pola($przed), $pola($po) + ['kwota' => $kwota], $op);
        return 'ok';
    });
}

// Rachunki innego świata z ostatnią operacją (podgląd MG, tylko odczyt, na podanym połączeniu).
function ksiega_inny_swiat(PDO $db): array
{
    $w = [];
    $q = $db->query("SELECT r.podmiot_rodzaj, r.podmiot_id, r.saldo, p.kwota, p.czas_s, o.tytul FROM ksiega_rachunki r
        LEFT JOIN ksiega_pozycje p ON p.id = (SELECT x.id FROM ksiega_pozycje x WHERE x.rachunek_id = r.id ORDER BY x.czas_s DESC, x.id DESC LIMIT 1)
        LEFT JOIN ksiega_operacje o ON o.id = p.operacja_id WHERE r.podmiot_rodzaj IN ('gracz','firma')");
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $w[ksiega_klucz_podmiotu($r)] = ['saldo' => (int) $r['saldo'], 'ostatnia' => $r['kwota'] === null ? null
            : ['czas' => date('c', (int) $r['czas_s']), 'kwota' => (int) $r['kwota'], 'tytul' => (string) $r['tytul']]];
    }
    return $w;
}

// ---------- test spójności T1 i archiwum ----------

// Trzy warunki: suma całej księgi = 0, suma pozycji każdej operacji = 0, saldo rachunku = suma jego pozycji (z archiwum).
// Wszystko z jednego obrazu bazy (transakcja), więc trwające zapisy nie dają fałszywego alarmu.
function ksiega_test(): array
{
    return ksiega_transakcja(function () {
        $db = ksiega_db();
        $suma = (int) $db->query('SELECT (SELECT COALESCE(SUM(kwota), 0) FROM ksiega_pozycje) + (SELECT COALESCE(SUM(wplywy - wyplywy), 0) FROM ksiega_salda_okresu)')->fetchColumn();
        $operacje = $db->query('SELECT o.op, SUM(p.kwota) AS roznica FROM ksiega_pozycje p JOIN ksiega_operacje o ON o.id = p.operacja_id
            GROUP BY p.operacja_id, o.op HAVING SUM(p.kwota) <> 0 LIMIT 20')->fetchAll(PDO::FETCH_ASSOC);
        $rachunki = $db->query("SELECT r.podmiot_rodzaj, r.podmiot_id, g.nazwa, r.saldo, COALESCE(p.s, 0) + COALESCE(a.s, 0) AS z_pozycji FROM ksiega_rachunki r
            JOIN gosp_podmioty g ON g.rodzaj = r.podmiot_rodzaj AND g.id = r.podmiot_id
            LEFT JOIN (SELECT rachunek_id, SUM(kwota) AS s FROM ksiega_pozycje GROUP BY rachunek_id) p ON p.rachunek_id = r.id
            LEFT JOIN (SELECT rachunek_id, SUM(wplywy - wyplywy) AS s FROM ksiega_salda_okresu GROUP BY rachunek_id) a ON a.rachunek_id = r.id
            WHERE r.rodzaj = 'glowny' AND (r.saldo < 0 OR r.saldo <> COALESCE(p.s, 0) + COALESCE(a.s, 0)) LIMIT 20")->fetchAll(PDO::FETCH_ASSOC);
        $ok = $suma === 0 && !$operacje && !$rachunki;
        return ['ok' => $ok, 'suma' => $suma, 'operacje' => $operacje, 'rachunki' => $rachunki,
            'opis' => $ok ? 'księga się zgadza' : "BŁĄD: suma {$suma}, operacji " . count($operacje) . ', rachunków ' . count($rachunki)];
    });
}

// Stare operacje → sumy okresów. Kursy i koszty floty po 90 dobach świata (i dobie realnej), reszta po roku świata
// (i 30 dniach realnych). Zawsze całe operacje, w porcjach po jednej transakcji. Otwarcie księgi zostaje na zawsze.
function ksiega_archiwum(float $budzet = 1.5): int
{
    $db = ksiega_db();
    $start = microtime(true);
    $okres = max(30 * 86400, (int) round(min(368 * 86400, zegar_tempo(zegar_swiata()) * 3600)));
    $razem = 0;
    foreach ([[1, 90, 1], [0, 368, 30]] as [$masowa, $dobSwiata, $dobRealnych]) {
        $swiat = czas_teraz() - $dobSwiata * 86400;
        $real = time() - $dobRealnych * 86400;
        do {
            $n = ksiega_transakcja(function () use ($db, $masowa, $swiat, $real, $okres) {
                $id = $db->query("SELECT id FROM ksiega_operacje WHERE masowa = {$masowa} AND real_s < {$real} AND czas_s < {$swiat} AND rodzaj <> 'otwarcie'
                    ORDER BY real_s LIMIT " . KSIEGA_ARCHIWUM_PORCJA . ' FOR UPDATE')->fetchAll(PDO::FETCH_COLUMN);
                if (!$id) return 0;
                $in = implode(',', array_map('intval', $id));
                $db->exec("INSERT INTO ksiega_salda_okresu (rachunek_id, okres_od_s, okres_do_s, rodzaj, wplywy, wyplywy, pozycji)
                    SELECT rachunek_id, FLOOR(czas_s / {$okres}) * {$okres}, MAX(FLOOR(czas_s / {$okres}) * {$okres}) + {$okres}, rodzaj,
                        SUM(GREATEST(kwota, 0)), SUM(GREATEST(-kwota, 0)), COUNT(*)
                    FROM ksiega_pozycje WHERE operacja_id IN ({$in}) GROUP BY rachunek_id, FLOOR(czas_s / {$okres}) * {$okres}, rodzaj
                    ON DUPLICATE KEY UPDATE okres_do_s = GREATEST(okres_do_s, VALUES(okres_do_s)), wplywy = wplywy + VALUES(wplywy),
                        wyplywy = wyplywy + VALUES(wyplywy), pozycji = pozycji + VALUES(pozycji)");
                $db->exec("DELETE FROM ksiega_pozycje WHERE operacja_id IN ({$in})");
                $db->exec("DELETE FROM ksiega_operacje WHERE id IN ({$in})");
                return count($id);
            });
            $razem += $n;
        } while ($n === KSIEGA_ARCHIWUM_PORCJA && microtime(true) - $start < $budzet);
    }
    return $razem;
}

// Krok crona: zaległe dochody stałe, archiwum i raz na dobę realną test T1 (wynik w panelu MG → Gospodarka → Procesy).
function ksiega_krok(): string
{
    if (!bank_ksiega()) return 'księga nieotwarta';
    $wyplat = ksiega_dochody_wyplac();
    $zarchiwizowano = ksiega_archiwum();
    $q = ksiega_db()->query("SELECT ostatni_real_s FROM swiat_kroki WHERE klucz = 'ksiega:t1'")->fetchColumn();
    if (!$q || time() - (int) $q >= 86400) {
        $t = microtime(true);
        $test = ksiega_test();
        gosp_krok_zapisz('ksiega:t1', (microtime(true) - $t) * 1000, $test['opis']);
        if (!$test['ok']) dziennik_bledow('ksiega T1: ' . json_encode($test, JSON_UNESCAPED_UNICODE));
    }
    return "wypłat {$wyplat}, do archiwum {$zarchiwizowano}";
}

// Emisja (z rachunków świata do gry) i pochłanianie w 14 ostatnich okresach: doba świata, a przy szybkim tempie godzina realna, najwyżej rok świata.
function ksiega_bilans(): array
{
    $okres = max(86400, (int) round(min(368 * 86400, zegar_tempo(zegar_swiata()) * 3600)));
    $od = (intdiv(czas_teraz(), $okres) - 13) * $okres;
    $q = ksiega_db()->query("SELECT FLOOR(p.czas_s / {$okres}) * {$okres} AS od_s, r.podmiot_id AS rachunek, p.rodzaj, SUM(GREATEST(-p.kwota, 0)) AS emisja, SUM(GREATEST(p.kwota, 0)) AS pochlanianie
        FROM ksiega_rachunki r JOIN ksiega_pozycje p ON p.rachunek_id = r.id AND p.czas_s >= {$od}
        WHERE r.rodzaj = 'techniczny' GROUP BY FLOOR(p.czas_s / {$okres}) * {$okres}, r.podmiot_id, p.rodzaj ORDER BY od_s DESC, rachunek, p.rodzaj");
    return ['okres_s' => $okres, 'wiersze' => array_map(fn($r) => ['od_s' => (int) $r['od_s'], 'rachunek' => $r['rachunek'], 'rodzaj' => $r['rodzaj'],
        'emisja' => (int) $r['emisja'], 'pochlanianie' => (int) $r['pochlanianie']], $q->fetchAll(PDO::FETCH_ASSOC))];
}

// ---------- otwarcie księgi ----------

// Przenosi dawny bank do księgi i ją włącza, wszystko w jednej transakcji pod blokadą dokumentu „bank”. Ujemne salda
// zaczynają od zera, kredyty firm przechodzą na linie kredytowe. Dawny dokument zostaje nietknięty (powrót: ksiega_wl = 0).
// Ponowne otwarcie po powrocie księguje tylko różnicę względem tego, co już jest na rachunkach.
function ksiega_otworz(array $mg, string $powod): array
{
    $nazwy = bank_wlasciciele();
    $firmy = array_column(wczytaj('firmy', firmy_puste())['firmy'] ?? [], null, 'id');
    return zmien('bank', function (&$bank) use ($mg, $powod, $nazwy, $firmy) {
        if (bank_ksiega(true)) blad('Księga jest już otwarta.', 409);
        bank_rozlicz_dochody($bank);
        $db = ksiega_db();
        $w = ['rachunkow' => 0, 'salda' => 0, 'kredyty' => 0, 'umorzono_dlugu' => 0];
        foreach ($nazwy as $klucz => $nazwa) {
            $klucz = (string) $klucz;
            $konto = $bank['konta'][$klucz] ?? null;
            [$rodzaj, $id] = ksiega_podmiot($klucz);
            $kredyt = $rodzaj === 'firma' && isset($firmy[$id]['dane']['ttd']) ? (int) ($firmy[$id]['dane']['ttd']['kredyt'] ?? 0) : null;
            if (!$konto && $kredyt === null) continue; // rachunek założy pierwsze użycie
            $rid = (int) ksiega_rachunek($rodzaj, $id, (string) $nazwa, (string) ($konto['numer'] ?? ''))['id'];
            $r = ksiega_zablokuj([$rid])[$rid];
            $saldo = (int) ($konto['saldo'] ?? 0);
            $w['rachunkow']++;
            $w['salda'] += max(0, $saldo);
            $w['umorzono_dlugu'] += max(0, -$saldo);
            $dKredyt = max(0, (int) $kredyt) - $r['kredyt_uzyto'];
            $dSaldo = max(0, $saldo) - $r['saldo'];
            $pozycje = array_filter([$rid => $dSaldo, ksiega_techniczny('bank') => -$dKredyt, ksiega_techniczny('mg') => $dKredyt - $dSaldo]);
            if ($pozycje && ksiega_ksieguj("otw:{$rid}:" . time(), $pozycje, ['rodzaj' => 'otwarcie', 'strona' => 'Bank Galaktyczny', 'tytul' => 'Saldo z dawnego banku', 'bez_splaty' => true]) !== 'ok') {
                throw new RuntimeException("Otwarcie rachunku {$klucz} nie przeszło.");
            }
            if ($kredyt !== null) {
                $w['kredyty'] += max(0, $kredyt);
                $r = ['kredyt_limit' => max($kredyt, ksiega_limit_wylicz($id)), 'kredyt_limit_s' => czas_teraz(), 'kredyt_uzyto' => max(0, $kredyt),
                    'odsetki_do_s' => (int) ($firmy[$id]['dane']['ttd']['rozliczono_s'] ?? 0) ?: czas_teraz()] + $r;
                ksiega_kredyt_zapisz($r);
            }
            foreach ($bank['odbiorcy'][$klucz] ?? [] as $o) {
                $db->prepare('INSERT INTO ksiega_odbiorcy (rachunek_id, numer, nazwa) VALUES (?,?,?) ON DUPLICATE KEY UPDATE nazwa = VALUES(nazwa)')
                    ->execute([$rid, (string) $o['numer'], mb_substr((string) $o['nazwa'], 0, 60)]);
            }
        }
        $db->exec('DELETE FROM ksiega_dochody_stale');
        foreach ($bank['dochody'] ?? [] as $d) {
            if (!isset($nazwy[$d['uid']])) continue;
            $rid = (int) ksiega_rachunek_klucza((string) $d['uid'], (string) $nazwy[$d['uid']])['id'];
            $dzien = max(1, min(28, (int) $d['dzien']));
            $nast = DateTimeImmutable::createFromFormat('!Y-m', (string) $d['ostatnio'])->modify('+1 month')->format('Y-m');
            $db->prepare('INSERT INTO ksiega_dochody_stale (id, rachunek_id, kwota, dzien, zrodlo, tytul, nastepna_s) VALUES (?,?,?,?,?,?,?)')
                ->execute([(string) $d['id'], $rid, (int) $d['kwota'], $dzien, mb_substr((string) ($d['zrodlo'] ?? ''), 0, 80), mb_substr((string) ($d['tytul'] ?? ''), 0, 140), ksiega_termin($nast, $dzien)]);
        }
        $db->exec("INSERT INTO gosp_oplaty_slownik (klucz, wartosc, jednostka, opis) VALUES ('ksiega_wl', 1, '0 albo 1', 'czy bank działa na księdze')
            ON DUPLICATE KEY UPDATE wartosc = 1");
        gosp_mg_zapisz($mg, 'mg_ksiega_otwarcie', 'swiat', instancja_kod() ?? 'gra', $powod, ['ksiega' => false], ['ksiega' => true] + $w);
        return $w;
    }, bank_pusty());
}

function obsluz_ksiega(string $akcja, bool $post): void
{
    switch ($akcja) {

        case 'ksiega_wyciag':
            if ($post) blad('Ta akcja tylko odczytuje (GET).', 405);
            $u = wymagaj_logowania();
            $fid = (string) ($_GET['firma'] ?? '');
            $klucz = (string) $u['id'];
            if ($fid !== '') {
                $f = array_column(wczytaj('firmy', firmy_puste())['firmy'] ?? [], null, 'id')[$fid] ?? null;
                if (!$f || (!firma_rola($f, (string) $u['id']) && $u['rola'] !== 'mg')) blad('Brak dostępu do rachunku tej firmy.', 403);
                $klucz = 'f:' . $fid;
            }
            if (!bank_ksiega()) odpowiedz(['transakcje' => [], 'dalej' => false]);
            $lista = ksiega_ruchy($klucz, BANK_HISTORIA + 1, null, (string) ($_GET['przed'] ?? ''));
            odpowiedz(['transakcje' => array_slice($lista, 0, BANK_HISTORIA), 'dalej' => count($lista) > BANK_HISTORIA]);

        case 'mg_ksiega_stan':
            wymagaj_mg();
            if ($post) blad('Ta akcja tylko odczytuje (GET).', 405);
            if (!tabela_sql_dostepna('ksiega_odbiorcy')) odpowiedz(['tabele' => false]);
            $db = ksiega_db();
            if (!bank_ksiega()) {
                $bank = wczytaj('bank', bank_pusty());
                $salda = array_column($bank['konta'], 'saldo');
                odpowiedz(['tabele' => true, 'otwarta' => false, 'rachunkow' => count($salda),
                    'salda' => array_sum(array_map(fn($s) => max(0, (int) $s), $salda)), 'ujemne' => array_sum(array_map(fn($s) => min(0, (int) $s), $salda))]);
            }
            $s = $db->query("SELECT COUNT(*) AS rachunkow, COALESCE(SUM(saldo), 0) AS podaz, COALESCE(SUM(CASE WHEN podmiot_rodzaj = 'npc' THEN saldo ELSE 0 END), 0) AS npc,
                COALESCE(SUM(kredyt_uzyto), 0) AS kredyty, COALESCE(SUM(zalegle), 0) AS zalegle FROM ksiega_rachunki WHERE rodzaj = 'glowny'")->fetch(PDO::FETCH_ASSOC);
            $dluznicy = $db->query("SELECT g.nazwa, r.zalegle, (SELECT MIN(z.powstala_s) FROM ksiega_zaleglosci z WHERE z.rachunek_id = r.id AND z.status = 'otwarta') AS od_s
                FROM ksiega_rachunki r JOIN gosp_podmioty g ON g.rodzaj = r.podmiot_rodzaj AND g.id = r.podmiot_id WHERE r.zalegle > 0 ORDER BY r.zalegle DESC LIMIT 30")->fetchAll(PDO::FETCH_ASSOC);
            $t1 = $db->query("SELECT ostatni_real_s, wynik FROM swiat_kroki WHERE klucz = 'ksiega:t1'")->fetch(PDO::FETCH_ASSOC) ?: null;
            odpowiedz(['tabele' => true, 'otwarta' => true, 'czas_realny' => time()] + array_map('intval', $s) + [
                'dluznicy' => array_map(fn($d) => ['nazwa' => $d['nazwa'], 'zalegle' => (int) $d['zalegle'], 'od_s' => (int) $d['od_s']], $dluznicy),
                't1' => $t1 ? ['kiedy_s' => (int) $t1['ostatni_real_s'], 'wynik' => $t1['wynik']] : null, 'bilans' => ksiega_bilans()]);

        case 'mg_ksiega_test':
            wymagaj_mg();
            if ($post) blad('Ta akcja tylko odczytuje (GET).', 405);
            if (!bank_ksiega()) blad('Księga nie jest otwarta.', 409);
            odpowiedz(ksiega_test());

        case 'mg_ksiega_otwarcie':
            $mg = wymagaj_mg();
            if (!$post) blad('Zła metoda.', 405);
            $powod = gosp_powod();
            gosp_wymagaj_tabel();
            if (!tabela_sql_dostepna('ksiega_odbiorcy')) blad('Brak tabel księgi: zaimportuj w phpMyAdmin plik 090_ksiega.sql.', 503);
            if (ttd_dostepna() && ttd_etap2()) ttd_rozlicz(); // zaległe kursy i koszty jeszcze w dawnym banku
            $w = ksiega_otworz($mg, $powod);
            bank_ksiega(true); // od teraz także w tym żądaniu
            try { ksiega_npc_uzgodnij(); } catch (Throwable $e) { dziennik_bledow('ksiega_npc: ' . $e->getMessage()); }
            odpowiedz(['ok' => true, 'wynik' => $w, 'test' => ksiega_test()]);

        default:
            blad('Nieznana akcja księgi.', 404);
    }
}
