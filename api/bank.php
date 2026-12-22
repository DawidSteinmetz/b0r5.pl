<?php
// Bank: konta postaci, przelewy, stali odbiorcy, stałe miesięczne dochody (ustawiane przez MG).
//
// Bank ma dwa tryby i te same funkcje w obu:
//   • dawny: wszystko leży w jednym dokumencie „bank”, zmienianym pod jedną blokadą;
//   • księga (Economy 2.0, api/ksiega.php): podwójny zapis w tabelach ksiega_*. Włącza ją MG przyciskiem „Otwórz księgę”,
//     osobno w każdym świecie; wyłącznik to ksiega_wl w gosp_oplaty_slownik (0 = dawny bank ze stanem z chwili otwarcia).
// Kto chce zmienić rachunek, woła bank_zmien(fn(&$bank) => …) i w środku bank_obciaz, bank_uznaj albo bank_przelej. W trybie
// księgi $bank jest tylko znacznikiem ['ksiega' => true], więc nie wolno sięgać wprost do $bank['konta'].
// Odczyty bez zapisu: bank_konta, bank_saldo, bank_ruchy.
//
// Stałe dochody wypłacamy „leniwie”: przy każdym wejściu do banku sprawdzamy, czy minął dzień
// wypłaty w miesiącu, i dopisujemy zaległe wypłaty. Serwer nie potrzebuje crona.

declare(strict_types=1);

const BANK_MAX_KWOTA = 1000000000;
const BANK_HISTORIA = 60;

function bank_pusty(): array
{
    return ['konta' => [], 'transakcje' => [], 'odbiorcy' => [], 'dochody' => []];
}

// Czy bank działa na księdze. $odNowa: sprawdź bieżący zapis z blokadą wiersza (po zajęciu blokady banku).
// Błąd bazy idzie dalej: nie wolno po cichu wrócić do dawnego banku.
function bank_ksiega(bool $odNowa = false): bool
{
    static $wl = null;
    if ($wl === null || $odNowa) {
        try {
            $wl = (float) polaczenie_bazy()->query("SELECT wartosc FROM gosp_oplaty_slownik WHERE klucz = 'ksiega_wl'" . ($odNowa ? ' LOCK IN SHARE MODE' : ''))->fetchColumn() > 0;
        } catch (PDOException $e) {
            if ((int) ($e->errorInfo[1] ?? 0) !== 1146) throw $e; // 1146: świat bez migracji 168
            $wl = false;
        }
    }
    if ($wl) gosp_wymagaj('ksiega');
    return $wl;
}

// Jedyna droga zapisu do banku. Cała funkcja to jedna transakcja (albo część trwającej).
function bank_zmien(callable $fn)
{
    $ksiega = function () use ($fn) {
        $bank = ['ksiega' => true];
        return $fn($bank);
    };
    if (bank_ksiega()) return ksiega_transakcja($ksiega);
    return zmien('bank', function (&$bank) use ($fn, $ksiega) {
        // MG mógł otworzyć księgę, gdy czekaliśmy na blokadę dokumentu.
        return bank_ksiega(true) ? $ksiega() : $fn($bank);
    }, bank_pusty());
}

// Rachunki do odczytu: klucz => numer, saldo, srodki (saldo i wolny kredyt), zalegle, kredyt, limit (null = bez linii).
// $klucze = null: wszystkie rachunki graczy i firm.
function bank_konta(?array $klucze = null): array
{
    if (bank_ksiega()) return ksiega_konta($klucze);
    $w = [];
    foreach (wczytaj('bank', bank_pusty())['konta'] as $klucz => $k) {
        if ($klucze !== null && !in_array((string) $klucz, $klucze, true)) continue;
        $w[$klucz] = ['numer' => $k['numer'], 'saldo' => (int) $k['saldo'], 'srodki' => (int) $k['saldo'], 'zalegle' => 0, 'kredyt' => 0, 'limit' => null];
    }
    return $w;
}

function bank_saldo(string $klucz): int
{
    return bank_konta([$klucz])[$klucz]['saldo'] ?? 0;
}

// Ostatnie operacje rachunku od najnowszej, z polem kierunek (wplyw / wyplyw).
function bank_ruchy(string $klucz, int $ile): array
{
    if (bank_ksiega()) return ksiega_ruchy($klucz, $ile);
    $t = array_values(array_filter(wczytaj('bank', bank_pusty())['transakcje'], fn($x) => $x['od'] === $klucz || $x['do'] === $klucz));
    usort($t, fn($a, $b) => strtotime($b['czas']) <=> strtotime($a['czas']));
    return array_map(fn($x) => $x + ['kierunek' => $x['do'] === $klucz ? 'wplyw' : 'wyplyw'], array_slice($t, 0, $ile));
}

// Kapitał założycielski firmy, tylko gdy nie ma ona jeszcze rachunku.
function bank_kapital(array &$bank, string $klucz, int $kwota, string $nazwa): void
{
    if (!empty($bank['ksiega'])) {
        if (isset(ksiega_konta([$klucz])[$klucz])) return;
    } elseif (isset($bank['konta'][$klucz])) return;
    bank_uznaj($bank, $klucz, $kwota, 'Kapitał założycielski', 'Rejestracja spółki ' . $nazwa, [$klucz => $nazwa], ['swiat' => 'mg', 'rodzaj' => 'kapital', 'op' => 'kapital:' . $klucz]);
}

function bank_nowy_numer(array $bank): string
{
    $zajete = array_column($bank['konta'], 'numer');
    do {
        $n = sprintf('%04d-%04d-%04d', random_int(1000, 9999), random_int(0, 9999), random_int(0, 9999));
    } while (in_array($n, $zajete, true));
    return $n;
}

// Konto zakładamy przy pierwszym wejściu postaci do banku.
function bank_konto(array &$bank, string $uid): array
{
    if (!empty($bank['ksiega'])) {
        if (!isset(ksiega_konta([$uid])[$uid])) ksiega_rachunek_klucza($uid, (string) (bank_wlasciciele()[$uid] ?? ''));
        return ksiega_konta([$uid])[$uid];
    }
    if (!isset($bank['konta'][$uid])) {
        $bank['konta'][$uid] = ['numer' => bank_nowy_numer($bank), 'saldo' => 0, 'zalozono' => date('c', czas_teraz())];
    }
    return $bank['konta'][$uid];
}

function bank_uid_po_numerze(array $bank, string $numer): ?string
{
    if (!empty($bank['ksiega'])) return ksiega_klucz_po_numerze($numer);
    foreach ($bank['konta'] as $uid => $k) {
        if ($k['numer'] === $numer) {
            return (string) $uid;
        }
    }
    return null;
}

function bank_postacie(): array
{
    $p = [];
    foreach (uzytkownicy() as $u) {
        $p[$u['id']] = $u['postac'];
    }
    return $p;
}

// Właściciele rachunków: postacie (klucz = id użytkownika) i firmy (klucz = „f:” + id firmy).
function bank_wlasciciele(): array
{
    $w = bank_postacie();
    foreach (wczytaj('firmy', ['firmy' => []])['firmy'] as $f) {
        $w['f:' . $f['id']] = $f['nazwa'];
    }
    return $w;
}

// Przelew między rachunkami. Zwraca 'ok', 'brak' (nie ma odbiorcy), 'wlasne', 'srodki' albo 'zaleglosc' (księga: najpierw
// spłata zaległości). Pole „nonce” w żądaniu chroni przed podwójnym wykonaniem (tylko księga).
function bank_przelej(array &$bank, string $od, string $numer, int $kwota, string $tytul, array $nazwy): string
{
    $nadawca = bank_konto($bank, $od);
    $do = bank_uid_po_numerze($bank, $numer);
    if (!$do || !isset($nazwy[$do])) return 'brak';
    if ($do === $od) return 'wlasne';
    if (!empty($bank['ksiega'])) return ksiega_przelew($od, $do, $kwota, $tytul, $nazwy, ksiega_op_formularza('prz', $od));
    if ($nadawca['saldo'] < $kwota) return 'srodki';
    $bank['konta'][$od]['saldo'] -= $kwota;
    $bank['konta'][$do]['saldo'] += $kwota;
    bank_zapisz_transakcje($bank, [
        'typ' => 'przelew',
        'od' => $od, 'od_nazwa' => $nazwy[$od] ?? '?', 'od_numer' => $nadawca['numer'],
        'do' => $do, 'do_nazwa' => $nazwy[$do], 'do_numer' => $numer,
        'kwota' => $kwota,
        'tytul' => $tytul,
    ]);
    return 'ok';
}

// Wypłata z rachunku „na zewnątrz” (zakup, gotówka dla kogoś bez rachunku). Zwraca 'ok' albo 'srodki'.
// $opcje (tylko księga): swiat (rachunek świata: rynek, tlo, bank, mg, gotowka; domyślnie tlo), rodzaj operacji,
// op (własny klucz idempotencji), tryb 'zakup' (firma może sięgnąć po wolny limit kredytu).
function bank_obciaz(array &$bank, string $od, int $kwota, string $odbiorca, string $tytul, array $nazwy, array $opcje = []): string
{
    if (!empty($bank['ksiega'])) return ksiega_obciaz($od, $kwota, $odbiorca, $tytul, (string) ($nazwy[$od] ?? ''), $opcje);
    $konto = bank_konto($bank, $od);
    if ($konto['saldo'] < $kwota) return 'srodki';
    $bank['konta'][$od]['saldo'] -= $kwota;
    bank_zapisz_transakcje($bank, [
        'typ' => 'wyplata',
        'od' => $od, 'od_nazwa' => $nazwy[$od] ?? '?', 'od_numer' => $konto['numer'],
        'do' => null, 'do_nazwa' => $odbiorca, 'do_numer' => '',
        'kwota' => $kwota,
        'tytul' => $tytul,
    ]);
    return 'ok';
}

// Wpływ „z zewnątrz” (np. sprzedaż na giełdzie portowej). $opcje jak w bank_obciaz().
function bank_uznaj(array &$bank, string $do, int $kwota, string $nadawca, string $tytul, array $nazwy, array $opcje = []): void
{
    if (!empty($bank['ksiega'])) { ksiega_uznaj($do, $kwota, $nadawca, $tytul, (string) ($nazwy[$do] ?? ''), $opcje); return; }
    $konto = bank_konto($bank, $do);
    $bank['konta'][$do]['saldo'] += $kwota;
    bank_zapisz_transakcje($bank, [
        'typ' => 'wplata',
        'od' => null, 'od_nazwa' => $nadawca, 'od_numer' => '',
        'do' => $do, 'do_nazwa' => $nazwy[$do] ?? '?', 'do_numer' => $konto['numer'],
        'kwota' => $kwota,
        'tytul' => $tytul,
    ]);
}

// Saldo, numer i historia jednego rachunku (np. firmy).
function bank_wyciag(array &$bank, string $klucz, int $ile = BANK_HISTORIA): array
{
    $konto = bank_konto($bank, $klucz);
    if (!empty($bank['ksiega'])) {
        $t = ksiega_ruchy($klucz, $ile + 1);
        return ['konto' => $konto, 'transakcje' => array_slice($t, 0, $ile), 'dalej' => count($t) > $ile];
    }
    $t = array_values(array_filter($bank['transakcje'], fn($x) => $x['od'] === $klucz || $x['do'] === $klucz));
    usort($t, fn($a, $b) => strtotime($b['czas']) <=> strtotime($a['czas']));
    $t = array_map(fn($x) => $x + ['kierunek' => $x['do'] === $klucz ? 'wplyw' : 'wyplyw'], array_slice($t, 0, $ile));
    return ['konto' => $konto, 'transakcje' => $t];
}

function bank_blad_przelewu(string $wynik): void
{
    if ($wynik === 'brak') blad('Rachunek o tym numerze nie istnieje.', 404);
    if ($wynik === 'wlasne') blad('Nie można wysłać przelewu na ten sam rachunek.');
    if ($wynik === 'srodki') blad('Niewystarczające środki na rachunku.');
    if ($wynik === 'zaleglosc') blad('Rachunek ma zaległości. Przelewy ruszą, gdy wpływy je spłacą.');
}

function bank_zapisz_transakcje(array &$bank, array $t): void
{
    // Podany „czas” (np. dzień należnej wypłaty) ma pierwszeństwo przed chwilą zapisu.
    $bank['transakcje'][] = $t + ['id' => id(), 'czas' => date('c', czas_teraz())];
}

// Wypłata zaległych stałych dochodów, aż do bieżącego miesiąca.
function bank_rozlicz_dochody(array &$bank): void
{
    if (!empty($bank['ksiega'])) { ksiega_dochody_wyplac(); return; }
    $postacie = bank_wlasciciele();
    $teraz = (new DateTimeImmutable())->setTimestamp(czas_teraz());
    foreach ($bank['dochody'] as &$d) {
        if (!isset($postacie[$d['uid']])) {
            continue; // konto postaci usunięte
        }
        $dzien = max(1, min(28, (int) $d['dzien']));
        $miesiac = DateTimeImmutable::createFromFormat('!Y-m', $d['ostatnio'])->modify('+1 month');
        // Bezpiecznik: najwyżej 24 zaległe wypłaty naraz.
        for ($i = 0; $i < 24; $i++) {
            $termin = $miesiac->setDate((int) $miesiac->format('Y'), (int) $miesiac->format('m'), $dzien);
            if ($termin > $teraz) {
                break;
            }
            $konto = bank_konto($bank, $d['uid']);
            $bank['konta'][$d['uid']]['saldo'] += (int) $d['kwota'];
            bank_zapisz_transakcje($bank, [
                'typ' => 'dochod',
                'od' => null, 'od_nazwa' => $d['zrodlo'] ?: 'Wpłata cykliczna', 'od_numer' => '',
                'do' => $d['uid'], 'do_nazwa' => $postacie[$d['uid']], 'do_numer' => $konto['numer'],
                'kwota' => (int) $d['kwota'],
                'tytul' => $d['tytul'],
                'czas' => $termin->format('c'),
            ]);
            $d['ostatnio'] = $miesiac->format('Y-m');
            $miesiac = $miesiac->modify('+1 month');
        }
    }
    unset($d);
    // Historia nie rośnie bez końca: trzymamy ostatnie 5000 operacji w całym banku.
    if (count($bank['transakcje']) > 5000) {
        $bank['transakcje'] = array_slice($bank['transakcje'], -5000);
    }
}

function bank_kwota($v): int
{
    $k = filter_var($v, FILTER_VALIDATE_INT);
    if ($k === false || abs($k) > BANK_MAX_KWOTA) {
        blad('Nieprawidłowa kwota.');
    }
    return $k;
}

function bank_numer(string $v): string
{
    $cyfry = preg_replace('/\D/', '', $v);
    if (strlen($cyfry) !== 12) {
        blad('Numer rachunku ma 12 cyfr.');
    }
    return substr($cyfry, 0, 4) . '-' . substr($cyfry, 4, 4) . '-' . substr($cyfry, 8, 4);
}

// Rachunki z księgi innego świata albo null, gdy tamten świat działa na dawnym banku.
function bank_ksiega_innego_swiata(PDO $db): ?array
{
    try {
        $wl = (float) $db->query("SELECT wartosc FROM gosp_oplaty_slownik WHERE klucz = 'ksiega_wl'")->fetchColumn() > 0;
    } catch (PDOException $e) {
        if ((int) ($e->errorInfo[1] ?? 0) !== 1146) throw $e;
        return null;
    }
    if (!$wl) return null;
    gosp_wymagaj('ksiega');
    return ksiega_inny_swiat($db);
}

// Rachunki z pozostałych światów (tylko odczyt, dla MG): każdy świat ma osobny bank, a postacie są wspólne, więc wpłata
// zaksięgowana w niewłaściwym świecie wygląda jak zaginiona. Pomija rachunki puste i bez operacji.
function bank_inne_swiaty(): array
{
    $w = [];
    foreach ([null, ...array_map('strval', array_keys(instancje_konfiguracja()))] as $kod) {
        if ($kod === instancja_kod()) continue;
        $swiat = ['nazwa' => instancja_opis($kod)['nazwa'], 'konta' => [], 'blad' => false];
        try {
            $db = polaczenie_swiata($kod);
            if ($konta = bank_ksiega_innego_swiata($db)) {
                $nazwy = bank_postacie();
                foreach ((dsql_wczytaj($db, 'firmy') ?? [])['firmy'] ?? [] as $f) $nazwy['f:' . $f['id']] = $f['nazwa'];
                foreach ($konta as $klucz => $k) {
                    if (isset($nazwy[$klucz]) && ($k['saldo'] !== 0 || $k['ostatnia'])) $swiat['konta'][] = ['wlasciciel' => $nazwy[$klucz]] + $k;
                }
                $w[] = $swiat;
                continue;
            }
            $dok = ['bank' => dsql_wczytaj($db, 'bank') ?? [], 'firmy' => dsql_wczytaj($db, 'firmy') ?? []];
            $nazwy = bank_postacie();
            foreach ($dok['firmy']['firmy'] ?? [] as $f) $nazwy['f:' . $f['id']] = $f['nazwa'];
            $ostatnie = [];
            foreach ($dok['bank']['transakcje'] ?? [] as $t) {
                foreach ([[$t['od'] ?? null, -1], [$t['do'] ?? null, 1]] as [$klucz, $znak]) {
                    if ($klucz === null || (isset($ostatnie[$klucz]) && strtotime($t['czas']) < strtotime($ostatnie[$klucz]['czas']))) continue;
                    $ostatnie[$klucz] = ['czas' => $t['czas'], 'kwota' => $znak * (int) $t['kwota'], 'tytul' => (string) ($t['tytul'] ?? '')];
                }
            }
            foreach ($dok['bank']['konta'] ?? [] as $klucz => $k) {
                if (!isset($nazwy[$klucz]) || ((int) $k['saldo'] === 0 && !isset($ostatnie[$klucz]))) continue;
                $swiat['konta'][] = ['wlasciciel' => $nazwy[$klucz], 'saldo' => (int) $k['saldo'], 'ostatnia' => $ostatnie[$klucz] ?? null];
            }
        } catch (Throwable $e) {
            dziennik_bledow('bank_inne_swiaty: ' . $e->getMessage());
            $swiat['blad'] = true;
        }
        $w[] = $swiat;
    }
    return $w;
}

// Stali odbiorcy jednego rachunku, alfabetycznie.
function bank_odbiorcy(array $bank, string $klucz): array
{
    $lista = !empty($bank['ksiega']) ? ksiega_odbiorcy($klucz) : ($bank['odbiorcy'][$klucz] ?? []);
    usort($lista, fn($a, $b) => strcasecmp($a['nazwa'], $b['nazwa']));
    return $lista;
}

// Dopisuje odbiorcę albo zmienia jego nazwę; $nazwa = null usuwa.
function bank_odbiorca(array &$bank, string $klucz, string $numer, ?string $nazwa): void
{
    if (!empty($bank['ksiega'])) { ksiega_odbiorca($klucz, $numer, $nazwa); return; }
    $lista = array_values(array_filter($bank['odbiorcy'][$klucz] ?? [], fn($o) => $o['numer'] !== $numer));
    if ($nazwa !== null) $lista[] = ['numer' => $numer, 'nazwa' => $nazwa];
    $bank['odbiorcy'][$klucz] = $lista;
}

// Obsługuje akcje banku (i kończy żądanie). Dla innych akcji nic nie robi.
function obsluz_bank(string $akcja, bool $post): void
{
    switch ($akcja) {

        case 'bank':
            $u = wymagaj_logowania();
            ttd_wczytaj(); ttd_rozlicz_jesli_trzeba(); // wpływy z kursów transportu przed odczytem salda
            $wynik = bank_zmien(function (&$bank) use ($u) {
                bank_rozlicz_dochody($bank);
                return bank_wyciag($bank, (string) $u['id']) + ['odbiorcy' => bank_odbiorcy($bank, (string) $u['id'])];
            });
            odpowiedz($wynik);

        case 'bank_sprawdz':
            $u = wymagaj_logowania();
            $numer = bank_numer((string) ($_GET['n'] ?? ''));
            $bank = bank_ksiega() ? ['ksiega' => true] : wczytaj('bank', bank_pusty());
            $uid = bank_uid_po_numerze($bank, $numer);
            $nazwy = bank_wlasciciele();
            if (!$uid || !isset($nazwy[$uid])) blad('Rachunek o tym numerze nie istnieje.', 404);
            odpowiedz(['numer' => $numer, 'postac' => $nazwy[$uid], 'wlasny' => $uid === $u['id']]);

        case 'bank_przelew':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $w = wejscie();
            $numer = bank_numer((string) ($w['numer'] ?? ''));
            $kwota = bank_kwota($w['kwota'] ?? null);
            $tytul = pole('tytul', 140);
            if ($kwota <= 0) blad('Kwota musi być większa od zera.');
            $postacie = bank_wlasciciele();
            $wynik = bank_zmien(function (&$bank) use ($u, $numer, $kwota, $tytul, $postacie, $w) {
                bank_rozlicz_dochody($bank);
                $wynik = bank_przelej($bank, $u['id'], $numer, $kwota, $tytul, $postacie);
                if ($wynik !== 'ok') return $wynik;
                $uid = bank_uid_po_numerze($bank, $numer);
                // Opcjonalnie od razu zapisz odbiorcę na liście stałych.
                if (!empty($w['zapisz'])) {
                    if (!in_array($numer, array_column(bank_odbiorcy($bank, (string) $u['id']), 'numer'), true)) {
                        $nazwa = mb_substr(trim((string) ($w['nazwa'] ?? '')), 0, 60) ?: $postacie[$uid];
                        bank_odbiorca($bank, (string) $u['id'], $numer, $nazwa);
                    }
                }
                return 'ok';
            });
            bank_blad_przelewu($wynik);
            odpowiedz(['ok' => true]);

        case 'bank_odbiorca_zapisz':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $numer = bank_numer(pole('numer', 20));
            $nazwa = pole('nazwa', 60);
            $postacie = bank_wlasciciele();
            $wynik = bank_zmien(function (&$bank) use ($u, $numer, $nazwa, $postacie) {
                $uid = bank_uid_po_numerze($bank, $numer);
                if (!$uid || !isset($postacie[$uid])) return 'brak';
                if ($uid === $u['id']) return 'wlasne';
                bank_odbiorca($bank, (string) $u['id'], $numer, $nazwa !== '' ? $nazwa : $postacie[$uid]);
                return 'ok';
            });
            if ($wynik === 'brak') blad('Rachunek o tym numerze nie istnieje.', 404);
            if ($wynik === 'wlasne') blad('To Twój własny rachunek.');
            odpowiedz(['ok' => true]);

        case 'bank_odbiorca_usun':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $numer = pole('numer', 20);
            bank_zmien(function (&$bank) use ($u, $numer) { bank_odbiorca($bank, (string) $u['id'], $numer, null); });
            odpowiedz(['ok' => true]);

        // ----- panel MG -----

        case 'mg_bank':
            wymagaj_mg();
            $us = uzytkownicy();
            $wynik = bank_zmien(function (&$bank) use ($us) {
                bank_rozlicz_dochody($bank);
                $ksiega = !empty($bank['ksiega']);
                $salda = $ksiega ? ksiega_konta() : [];
                $konto = function (string $klucz) use (&$bank, $salda) { return $salda[$klucz] ?? bank_konto($bank, $klucz); };
                $konta = [];
                foreach ($us as $x) {
                    if (($x['rola'] ?? '') === 'mg') continue;
                    $k = $konto((string) $x['id']);
                    $konta[] = ['uid' => $x['id'], 'postac' => $x['postac'], 'frakcja' => $x['frakcja'], 'numer' => $k['numer'], 'saldo' => $k['saldo'], 'kredyt' => $k['kredyt'] ?? 0, 'zalegle' => $k['zalegle'] ?? 0];
                }
                // Rachunki firm (klucz „f:” + id firmy).
                foreach (wczytaj('firmy', ['firmy' => []])['firmy'] as $f) {
                    $k = $konto('f:' . $f['id']);
                    $konta[] = ['uid' => 'f:' . $f['id'], 'postac' => $f['nazwa'], 'frakcja' => 'firma', 'numer' => $k['numer'], 'saldo' => $k['saldo'], 'kredyt' => $k['kredyt'] ?? 0, 'zalegle' => $k['zalegle'] ?? 0];
                }
                if ($ksiega) return ['ksiega' => true, 'konta' => $konta, 'dochody' => ksiega_dochody_lista(), 'transakcje' => ksiega_ostatnie(200)];
                return [
                    'ksiega' => false,
                    'konta' => $konta,
                    'dochody' => $bank['dochody'],
                    'transakcje' => (function ($t) {
                        usort($t, fn($a, $b) => strtotime($b['czas']) <=> strtotime($a['czas']));
                        return array_slice($t, 0, 200);
                    })($bank['transakcje']),
                ];
            });
            odpowiedz($wynik + ['inne_swiaty' => bank_inne_swiaty()]);

        case 'mg_bank_korekta':
            // Jednorazowa wpłata lub obciążenie (nagroda, kara, łapówka od NPC...).
            if (!$post) blad('Zła metoda.', 405);
            $mg = wymagaj_mg();
            $w = wejscie();
            $uid = pole('uid', 40);
            $kwota = bank_kwota($w['kwota'] ?? null);
            if ($kwota === 0) blad('Kwota nie może być zerem.');
            $postacie = bank_wlasciciele();
            if (!isset($postacie[$uid])) blad('Nie ma takiego rachunku.', 404);
            $zrodlo = pole('zrodlo', 80);
            $tytul = pole('tytul', 140);
            $powod = bank_ksiega() ? gosp_powod() : ''; // w księdze każda interwencja MG ma powód i wpis w dzienniku
            $wynik = bank_zmien(function (&$bank) use ($mg, $uid, $kwota, $zrodlo, $tytul, $postacie, $powod) {
                if (!empty($bank['ksiega'])) return ksiega_korekta($mg, $uid, $kwota, $zrodlo ?: 'Operacja bankowa', $tytul, (string) $postacie[$uid], $powod ?: gosp_powod());
                $konto = bank_konto($bank, $uid);
                $bank['konta'][$uid]['saldo'] += $kwota;
                bank_zapisz_transakcje($bank, [
                    'typ' => 'korekta',
                    'od' => $kwota > 0 ? null : $uid, 'od_nazwa' => $kwota > 0 ? ($zrodlo ?: 'Operacja bankowa') : $postacie[$uid], 'od_numer' => $kwota > 0 ? '' : $konto['numer'],
                    'do' => $kwota > 0 ? $uid : null, 'do_nazwa' => $kwota > 0 ? $postacie[$uid] : ($zrodlo ?: 'Operacja bankowa'), 'do_numer' => $kwota > 0 ? $konto['numer'] : '',
                    'kwota' => abs($kwota),
                    'tytul' => $tytul,
                ]);
                return 'ok';
            });
            if ($wynik !== 'ok') blad('Saldo tego rachunku jest mniejsze niż kwota obciążenia. Saldo nie może zejść poniżej zera.', 409);
            odpowiedz(['ok' => true]);

        case 'mg_bank_dochod_zapisz':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $w = wejscie();
            $uid = pole('uid', 40);
            if (!isset(bank_wlasciciele()[$uid])) blad('Nie ma takiego rachunku.', 404);
            $kwota = bank_kwota($w['kwota'] ?? null);
            if ($kwota === 0) blad('Kwota nie może być zerem.');
            $dzien = max(1, min(28, (int) ($w['dzien'] ?? 1)));
            $did = pole('id', 32);
            $d = [
                'uid' => $uid,
                'kwota' => $kwota,
                'dzien' => $dzien,
                'zrodlo' => pole('zrodlo', 80),
                'tytul' => pole('tytul', 140),
            ];
            bank_zmien(function (&$bank) use ($d, $did) {
                if (!empty($bank['ksiega'])) { ksiega_dochod_zapisz($did, $d); return; }
                foreach ($bank['dochody'] as &$x) {
                    if ($x['id'] === $did) {
                        $x = array_merge($x, $d);
                        return;
                    }
                }
                unset($x);
                // Nowy dochód: pierwsza wypłata w najbliższym dniu wypłaty (także w tym miesiącu,
                // jeśli ten dzień jeszcze nie minął).
                $teraz = (new DateTimeImmutable())->setTimestamp(czas_teraz());
                $ostatnio = (int) $teraz->format('j') >= $d['dzien']
                    ? $teraz->format('Y-m')
                    : $teraz->modify('first day of last month')->format('Y-m');
                $bank['dochody'][] = ['id' => id(), 'ostatnio' => $ostatnio] + $d;
            });
            odpowiedz(['ok' => true]);

        case 'mg_bank_dochod_usun':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $did = pole('id', 32);
            bank_zmien(function (&$bank) use ($did) {
                if (!empty($bank['ksiega'])) { ksiega_db()->prepare('DELETE FROM ksiega_dochody_stale WHERE id = ?')->execute([$did]); return; }
                $bank['dochody'] = array_values(array_filter($bank['dochody'], fn($x) => $x['id'] !== $did));
            });
            odpowiedz(['ok' => true]);
    }
}
