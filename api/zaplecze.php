<?php
// Ukryte zaplecze: wydobycie, przetop, magazyny i sprzedaż przez firmę-przykrywkę (migracja 141). Tylko gra właściwa.
//
// Każda akcja jest osobnym krokiem z wykonawcą, czasem, kosztem i jakością. Robią je porucznicy; właściciel ustala
// kierunek, czyta meldunki i rozstrzyga kłopoty. Bez odpowiedzi porucznik po dobie decyduje sam, według stylu działania.
// Cały stan to jeden dokument JSON (zaplecza.stan), liczony godzina po godzinie przy odczycie (zaplecze_godzina).
// Dane konkretnego zaplecza są tylko w bazie. Widzi je właściciel i MG, inne konta dostają {zaplecze: null}.
//
//   GET  zaplecze_stan                              → {zaplecze}
//   POST zaplecze_ustaw {styl, rezerwa, auto, linie: {kod: bool}, porucznicy: {funkcja: imię}}
//   POST zaplecze_partia {kod}                      → przygotuj partię teraz
//   POST zaplecze_decyzja {partia, wybor}           → odpowiedź porucznikowi

declare(strict_types=1);

const ZAPLECZE_FUNKCJE = ['kopalnie' => 'Porucznik kopalń', 'rafineria' => 'Porucznik rafinerii', 'kwatermistrz' => 'Kwatermistrz', 'szpiedzy' => 'Szef szpiegów',
    'transport' => 'Porucznik transportu', 'przeladunek' => 'Człowiek na miejscu', 'makler' => 'Makler', 'skarbnik' => 'Skarbnik'];
// Krok partii: [nazwa, funkcja, godziny, koszt kr]
const ZAPLECZE_KROKI = [
    'papiery' => ['Fałszywe listy przewozowe', 'szpiedzy', 12, 400],
    'rozpoznanie' => ['Rozpoznanie kontroli na trasie', 'szpiedzy', 6, 150],
    'zaladunek' => ['Załadunek i usunięcie oznaczeń', 'kwatermistrz', 4, 50],
    'lot' => ['Lot do pośrednika', 'transport', 10, 500],
    'przeladunek' => ['Przeładunek na firmę', 'przeladunek', 6, 200],
    'sprzedaz' => ['Sprzedaż na giełdzie', 'makler', 8, 0],
    'pieniadze' => ['Powrót pieniędzy', 'skarbnik', 12, 100],
];
// Styl: nazwa, mnożnik czasu kroków, dodatek do jakości, podejrzenie za partię, przerwa między partiami (h)
const ZAPLECZE_STYLE = ['ostroznie' => ['Ostrożnie', 1.4, 12, 4, 96], 'normalnie' => ['Normalnie', 1.0, 0, 7, 48], 'szybko' => ['Szybko', 0.65, -12, 12, 12]];
const ZAPLECZE_PARTIA_T = 40;          // ładowność jednego kursu
const ZAPLECZE_PARTIA_MIN_KR = 5000;   // mniejszej partii makler sam nie wyśle
const ZAPLECZE_KOSZT_DOBY = 300;       // racje i paliwo na dobę
const ZAPLECZE_KASA = 10000;           // tyle zostaje w kasie na koszty, reszta idzie na konto właściciela
const ZAPLECZE_NADRABIA_H = 1440;      // najwyżej 60 dób naraz

function zaplecze_uzupelnij(array $s): array
{
    $s += ['firma' => 'Firma handlowa', 'posrednik' => 'port pośredni', 'styl' => 'normalnie', 'rezerwa' => 5, 'auto' => true, 'podejrzenie' => 0.0,
        'kasa' => 5000, 'zapasy_dni' => 30.0, 'przerwa_h' => 0, 'linie' => [], 'porucznicy' => [], 'partia' => null, 'nr' => 0, 'meldunki' => [], 'historia' => [], 'do_wyplaty' => 0];
    foreach (ZAPLECZE_FUNKCJE as $f => $n) $s['porucznicy'][$f] = ($s['porucznicy'][$f] ?? []) + ['imie' => '', 'xp' => 0];
    foreach ($s['linie'] as $k => $l) {
        $s['linie'][$k] = $l + ['nazwa' => $k, 'miejsce' => '', 'stan' => 0.0, 'pojemnosc' => 100.0, 'doba' => 0.0, 'symbol' => '', 'cena' => 0.0, 'sprzedaz' => true,
            'ruda' => null, 'ruda_nazwa' => '', 'uzysk' => 0.6, 'awaria_h' => 0, 'ostatnia' => 0];
    }
    return $s;
}

function zaplecze_melduj(array &$s, int $t, string $funkcja, string $tekst): void
{
    array_unshift($s['meldunki'], ['t' => $t, 'kto' => $funkcja, 'tekst' => $tekst]);
    $s['meldunki'] = array_slice($s['meldunki'], 0, 40);
}

function zaplecze_jakosc(array $s, string $funkcja): int
{
    return max(5, min(100, mt_rand(35, 85) + (int) min(25, $s['porucznicy'][$funkcja]['xp'] * 1.5) + ZAPLECZE_STYLE[$s['styl']][2]));
}

function zaplecze_krok(array &$s, string $krok): void
{
    $s['partia']['krok'] = $krok;
    $s['partia']['zostalo_h'] = max(1, (int) round(ZAPLECZE_KROKI[$krok][2] * ZAPLECZE_STYLE[$s['styl']][1]));
    $s['kasa'] = max(0, $s['kasa'] - ZAPLECZE_KROKI[$krok][3]);
}

function zaplecze_nadwyzka(array $s, string $kod): float
{
    return round(max(0.0, min((float) ZAPLECZE_PARTIA_T, $s['linie'][$kod]['stan'] - $s['rezerwa'])), 2);
}

function zaplecze_rozlicz(array &$s, int $t, int $kwota, int $przerwa): void
{
    $p = $s['partia'];
    array_unshift($s['historia'], ['nr' => $p['nr'], 't' => $t, 'towar' => $p['towar'], 'ilosc' => $p['ilosc'], 'kwota' => $kwota]);
    $s['historia'] = array_slice($s['historia'], 0, 20);
    $s['partia'] = null;
    $s['przerwa_h'] = $przerwa;
}

function zaplecze_nowa_partia(array &$s, int $t, string $kod): void
{
    $ile = zaplecze_nadwyzka($s, $kod);
    $towar = $s['linie'][$kod]['nazwa'];
    $s['nr']++;
    $s['linie'][$kod]['stan'] = max(0, $s['linie'][$kod]['stan'] - $ile);
    $s['linie'][$kod]['ostatnia'] = $s['nr'];
    $s['partia'] = ['nr' => $s['nr'], 'kod' => $kod, 'towar' => $towar, 'ilosc' => $ile, 'jakosc' => [], 'decyzja' => null, 'kontrole' => false, 'lapowka' => 0, 'wartosc' => 0];
    zaplecze_krok($s, 'papiery');
    zaplecze_melduj($s, $t, 'kwatermistrz', "Partia {$s['nr']}: odkładam {$ile} t ({$towar}). Szpiedzy szukają papierów.");
}

// Pytanie do właściciela. $bezpieczny / $ryzykowny: [kod, napis]; po 24 h porucznik wybiera według stylu.
function zaplecze_pytaj(array &$s, int $t, string $funkcja, string $tekst, array $bezpieczny, array $ryzykowny): void
{
    $ryzyko = $s['styl'] === 'szybko' || ($s['styl'] === 'normalnie' && mt_rand(0, 1));
    $s['partia']['decyzja'] = ['kto' => $funkcja, 'tekst' => $tekst, 'zostalo_h' => 24, 'wybory' => [$bezpieczny, $ryzykowny], 'domyslny' => $ryzyko ? $ryzykowny[0] : $bezpieczny[0]];
    zaplecze_melduj($s, $t, $funkcja, $tekst);
}

function zaplecze_strata(array &$s, int $t, string $funkcja, string $tekst): void
{
    zaplecze_rozlicz($s, $t, 0, 72);
    zaplecze_melduj($s, $t, $funkcja, $tekst);
    if (mt_rand(1, 100) <= 25) {
        $s['porucznicy'][$funkcja] = ['imie' => '', 'xp' => 0];
        zaplecze_melduj($s, $t, $funkcja, 'Dotychczasowy człowiek wpadł. Jego miejsce zajmuje zastępca bez doświadczenia.');
    }
}

function zaplecze_decyduj(array &$s, int $t, string $wybor): void
{
    $kto = $s['partia']['decyzja']['kto'];
    $s['partia']['decyzja'] = null;
    switch ($wybor) {
        case 'popraw': zaplecze_krok($s, 'papiery'); zaplecze_melduj($s, $t, $kto, 'Szukamy lepszych papierów.'); break;
        case 'lec_papiery': zaplecze_krok($s, 'rozpoznanie'); zaplecze_melduj($s, $t, $kto, 'Lecimy na tych papierach.'); break;
        case 'czekaj': zaplecze_krok($s, 'rozpoznanie'); $s['partia']['zostalo_h'] += 24; zaplecze_melduj($s, $t, $kto, 'Czekamy dobę, aż kontrole zelżeją.'); break;
        case 'lec_kontrole': $s['partia']['kontrole'] = true; zaplecze_krok($s, 'zaladunek'); zaplecze_melduj($s, $t, $kto, 'Ryzykujemy. Ładujemy towar.'); break;
        case 'porzuc': zaplecze_strata($s, $t, $kto, 'Ładunek porzucony. Papiery zniszczone.'); break;
        case 'lapowka':
            $kwota = (int) $s['partia']['lapowka'];
            if ($s['kasa'] >= $kwota && mt_rand(1, 100) <= 75) {
                $s['kasa'] -= $kwota;
                $s['podejrzenie'] = min(100, $s['podejrzenie'] + 6);
                zaplecze_melduj($s, $t, $kto, "Urzędnik wziął {$kwota} kr i przepuścił ładunek.");
                zaplecze_krok($s, $s['partia']['krok'] === 'lot' ? 'przeladunek' : 'sprzedaz');
            } else {
                $s['podejrzenie'] = min(100, $s['podejrzenie'] + 15);
                zaplecze_strata($s, $t, $kto, $s['kasa'] < $kwota ? 'W kasie zabrakło na łapówkę. Ładunek zajęty.' : 'Urzędnik odmówił i wezwał straż. Ładunek zajęty.');
            }
    }
}

// $cena(linia) → [kr za tonę, prowizja].
function zaplecze_koniec_kroku(array &$s, int $t, callable $cena): void
{
    $krok = $s['partia']['krok'];
    $f = ZAPLECZE_KROKI[$krok][1];
    $j = zaplecze_jakosc($s, $f);
    $s['partia']['jakosc'][$krok] = $j;
    $s['porucznicy'][$f]['xp']++;
    $q = $s['partia']['jakosc'];
    switch ($krok) {
        case 'papiery':
            if ($j < 45) { zaplecze_pytaj($s, $t, $f, 'Listy przewozowe są słabej jakości. Szukać lepszych czy lecieć?', ['popraw', 'Szukaj lepszych'], ['lec_papiery', 'Lecimy']); return; }
            zaplecze_melduj($s, $t, $f, 'Mamy dobre listy przewozowe.');
            zaplecze_krok($s, 'rozpoznanie'); return;
        case 'rozpoznanie':
            if (mt_rand(1, 100) <= 10 + $s['podejrzenie'] / 2) { zaplecze_pytaj($s, $t, $f, 'Na trasie są wzmożone kontrole. Czekać dobę czy lecieć?', ['czekaj', 'Czekajcie'], ['lec_kontrole', 'Lecimy']); return; }
            zaplecze_melduj($s, $t, $f, 'Trasa wygląda na spokojną.');
            zaplecze_krok($s, 'zaladunek'); return;
        case 'zaladunek':
            zaplecze_melduj($s, $t, $f, $j < 45 ? 'Załadowane w pośpiechu. Oznaczenia mogły gdzieś zostać.' : 'Załadowane, oznaczenia usunięte.');
            zaplecze_krok($s, 'lot'); return;
        case 'lot':
        case 'przeladunek':
            // Kontrola: częstsza przy podejrzeniu, dużej partii i zlekceważonym ostrzeżeniu. Ratują papiery, załadunek i wykonawca.
            $szansa = 6 + $s['podejrzenie'] / 3 + $s['partia']['ilosc'] / 8 + ($s['partia']['kontrole'] ? 15 : 0);
            if (mt_rand(1, 100) <= $szansa) {
                $s['podejrzenie'] = min(100, $s['podejrzenie'] + 3);
                if (mt_rand(1, 100) > $q['papiery'] * 0.6 + $q['zaladunek'] * 0.25 + $j * 0.15) {
                    $kwota = $s['partia']['lapowka'] = 1000 + (int) round($s['partia']['ilosc'] * 25);
                    zaplecze_pytaj($s, $t, $f, "Kontrola zakwestionowała papiery. Urzędnik chce {$kwota} kr. Płacić czy porzucić ładunek?", ['porzuc', 'Porzućcie ładunek'], ['lapowka', 'Zapłaćcie']);
                    return;
                }
                zaplecze_melduj($s, $t, $f, 'Była kontrola. Papiery wytrzymały.');
            }
            zaplecze_melduj($s, $t, $f, $krok === 'lot' ? "Statek dotarł: {$s['posrednik']}." : "Towar przejęła firma {$s['firma']}.");
            zaplecze_krok($s, $krok === 'lot' ? 'przeladunek' : 'sprzedaz'); return;
        case 'sprzedaz':
            // Kurs giełdy i zwykła prowizja; duża partia zbija cenę (do 10%), słaby makler traci do 10%.
            [$kurs, $prowizja] = $cena($s['linie'][$s['partia']['kod']] ?? []);
            $ile = $s['partia']['ilosc'];
            $kwota = $s['partia']['wartosc'] = (int) round($ile * $kurs * (1 - $ile / 400 - (100 - $j) / 1000) * (1 - $prowizja));
            $s['podejrzenie'] = min(100, $s['podejrzenie'] + ZAPLECZE_STYLE[$s['styl']][3] + $ile / 10);
            zaplecze_melduj($s, $t, $f, "Sprzedane: {$ile} t za {$kwota} kr.");
            zaplecze_krok($s, 'pieniadze'); return;
        case 'pieniadze':
            ['nr' => $nr, 'wartosc' => $kwota] = $s['partia'];
            $s['kasa'] += $kwota;
            $wyplata = max(0, $s['kasa'] - ZAPLECZE_KASA);
            $s['kasa'] -= $wyplata;
            $s['do_wyplaty'] += $wyplata;
            zaplecze_rozlicz($s, $t, $kwota, ZAPLECZE_STYLE[$s['styl']][4]);
            zaplecze_melduj($s, $t, $f, "Partia {$nr} rozliczona. Na twoje konto: {$wyplata} kr, w kasie: {$s['kasa']} kr.");
    }
}

function zaplecze_godzina(array &$s, int $t, callable $cena): void
{
    $s['podejrzenie'] = max(0, $s['podejrzenie'] - 2 / 24);
    $s['zapasy_dni'] = max(0, $s['zapasy_dni'] - 1 / 24);
    if ($s['zapasy_dni'] < 5 && $s['kasa'] >= ZAPLECZE_KOSZT_DOBY * 10) {
        $s['kasa'] -= ZAPLECZE_KOSZT_DOBY * 10;
        $s['zapasy_dni'] += 10;
        zaplecze_melduj($s, $t, 'kwatermistrz', 'Kupione racje i paliwo na 10 dób.');
    }
    $tempo = ($s['zapasy_dni'] > 0 ? 1 : 0.3) / 24;
    foreach (array_keys($s['linie']) as $kod) {
        $l = $s['linie'][$kod];
        $hutnicza = $l['ruda'] !== null;
        if ($l['awaria_h'] > 0) {
            if (--$l['awaria_h'] === 0) { zaplecze_melduj($s, $t, 'kopalnie', "{$l['miejsce']}: kopalnia znowu pracuje."); $s['porucznicy']['kopalnie']['xp']++; }
        } else {
            $l[$hutnicza ? 'ruda' : 'stan'] += min(max(0, $l['pojemnosc'] - $l['stan'] - (float) $l['ruda']), $l['doba'] * $tempo);
            if (mt_rand(1, 2400) === 1) {
                $l['awaria_h'] = 40 - (int) min(25, $s['porucznicy']['kopalnie']['xp']);
                zaplecze_melduj($s, $t, 'kopalnie', "{$l['miejsce']}: awaria w kopalni, naprawa ok. {$l['awaria_h']} h.");
            }
        }
        if ($hutnicza && $l['ruda'] > 0) {
            $wsad = min($l['ruda'], $l['doba'] * 1.2 * $tempo);
            $l['ruda'] -= $wsad;
            $l['stan'] += $wsad * ($l['uzysk'] + min(0.1, $s['porucznicy']['rafineria']['xp'] / 500));
            if ($t % 604800 < 3600) { $s['porucznicy']['rafineria']['xp']++; zaplecze_melduj($s, $t, 'rafineria', 'Tydzień przetopu bez przestojów.'); }
        }
        $s['linie'][$kod] = $l;
    }
    if ($s['partia']) {
        if ($s['partia']['decyzja']) {
            if (--$s['partia']['decyzja']['zostalo_h'] <= 0) zaplecze_decyduj($s, $t, $s['partia']['decyzja']['domyslny']);
        } elseif (--$s['partia']['zostalo_h'] <= 0) zaplecze_koniec_kroku($s, $t, $cena);
        return;
    }
    if ($s['przerwa_h'] > 0) { $s['przerwa_h']--; return; }
    if (!$s['auto'] || ($s['styl'] !== 'szybko' && $s['podejrzenie'] > 50)) return;
    // Makler zmienia towary: najpierw ten, którego najdłużej nie sprzedawał.
    $kandydaci = array_filter(array_keys($s['linie']), fn($k) => $s['linie'][$k]['sprzedaz'] && zaplecze_nadwyzka($s, (string) $k) * $cena($s['linie'][$k])[0] >= ZAPLECZE_PARTIA_MIN_KR);
    usort($kandydaci, fn($a, $b) => $s['linie'][$a]['ostatnia'] <=> $s['linie'][$b]['ostatnia']);
    if ($kandydaci) zaplecze_nowa_partia($s, $t, (string) $kandydaci[0]);
}

function zaplecze_ceny(): callable
{
    $kursy = [];
    $prowizja = 0.005;
    try {
        $prowizja = (float) gielda_definicje()['ustawienia']['prowizja'];
        foreach (gielda_dociagnij() as $sym => $n) $kursy[$sym] = (float) end($n['c']);
    } catch (Throwable $e) { dziennik_bledow('zaplecze, kursy: ' . $e->getMessage()); }
    return fn(array $l): array => [(float) ($kursy[$l['symbol'] ?? ''] ?? $l['cena'] ?? 0), $prowizja];
}

// Doliczenie zaplecza do teraz, opcjonalna zmiana właściciela (zwraca treść błędu albo null) i zapis w jednej transakcji.
function zaplecze_przelicz(int $id, ?callable $zmiana = null): array
{
    $cena = zaplecze_ceny();
    $nazwy = bank_wlasciciele();
    $db = polaczenie_bazy();
    $db->beginTransaction();
    try {
        $q = $db->prepare('SELECT konto_login, stan, policzono FROM zaplecza WHERE id=? FOR UPDATE');
        $q->execute([$id]);
        $r = $q->fetch(PDO::FETCH_ASSOC);
        $s = zaplecze_uzupelnij(json_decode((string) $r['stan'], true, 64, JSON_THROW_ON_ERROR));
        $teraz = czas_teraz();
        $t = max((int) $r['policzono'] ?: $teraz, $teraz - ZAPLECZE_NADRABIA_H * 3600);
        while ($t + 3600 <= $teraz) { $t += 3600; zaplecze_godzina($s, $t, $cena); }
        $blad = $zmiana ? $zmiana($s, $teraz) : null;
        if ($s['do_wyplaty'] > 0) {
            foreach (uzytkownicy() as $x) {
                if (mb_strtolower((string) $x['login']) !== mb_strtolower((string) $r['konto_login'])) continue;
                $kwota = (int) $s['do_wyplaty'];
                zmien('bank', function (&$bank) use ($x, $kwota, $s, $nazwy) { bank_uznaj($bank, (string) $x['id'], $kwota, $s['firma'], 'Rozliczenie usług', $nazwy); }, bank_pusty());
                $s['do_wyplaty'] = 0;
                break;
            }
        }
        $db->prepare('UPDATE zaplecza SET stan=?, policzono=? WHERE id=?')->execute([json_encode($s, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), $t, $id]);
        $db->commit();
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        throw $e;
    }
    if ($blad) blad($blad, 409);
    foreach ($s['linie'] as $k => $l) $s['linie'][$k]['kurs'] = $cena($l)[0];
    unset($s['partia']['decyzja']['domyslny']);
    $s['kroki'] = array_map(fn($k) => ['nazwa' => $k[0], 'kto' => $k[1]], ZAPLECZE_KROKI);
    $s['funkcje'] = ZAPLECZE_FUNKCJE;
    $s['style'] = array_map(fn($x) => $x[0], ZAPLECZE_STYLE);
    return $s;
}

function obsluz_zaplecze(string $akcja, bool $post): void
{
    if (!in_array($akcja, ['zaplecze_stan', 'zaplecze_ustaw', 'zaplecze_partia', 'zaplecze_decyzja'], true)) return;
    $u = wymagaj_logowania();
    $id = 0;
    if (tabela_sql_dostepna('zaplecza')) {
        $mg = ($u['rola'] ?? '') === 'mg';
        $q = polaczenie_bazy()->prepare('SELECT id FROM zaplecza' . ($mg ? '' : ' WHERE LOWER(konto_login)=?') . ' ORDER BY id LIMIT 1');
        $q->execute($mg ? [] : [mb_strtolower((string) $u['login'])]);
        $id = (int) $q->fetchColumn();
    }
    if ($akcja === 'zaplecze_stan') odpowiedz(['zaplecze' => $id ? zaplecze_przelicz($id) : null]);
    if (!$post) blad('Zła metoda.', 405);
    if (!$id) blad('Nieznane polecenie.', 404);
    $w = wejscie();
    $zmiany = [
        'zaplecze_ustaw' => function (array &$s) use ($w): ?string {
            if (isset(ZAPLECZE_STYLE[(string) ($w['styl'] ?? '')])) $s['styl'] = (string) $w['styl'];
            if (isset($w['rezerwa'])) $s['rezerwa'] = max(0, min(100, (int) $w['rezerwa']));
            if (isset($w['auto'])) $s['auto'] = (bool) $w['auto'];
            foreach ((array) ($w['linie'] ?? []) as $k => $v) if (isset($s['linie'][$k])) $s['linie'][$k]['sprzedaz'] = (bool) $v;
            foreach ((array) ($w['porucznicy'] ?? []) as $f => $n) if (isset($s['porucznicy'][$f]) && is_string($n)) $s['porucznicy'][$f]['imie'] = mb_substr(trim($n), 0, 60);
            return null;
        },
        'zaplecze_partia' => function (array &$s, int $t) use ($w): ?string {
            $k = (string) ($w['kod'] ?? '');
            if ($s['partia']) return 'Ludzie zajmują się już inną partią.';
            if (!isset($s['linie'][$k]) || zaplecze_nadwyzka($s, $k) < 0.1) return 'Nie ma nadwyżki ponad zapas.';
            zaplecze_nowa_partia($s, $t, $k);
            return null;
        },
        'zaplecze_decyzja' => function (array &$s, int $t) use ($w): ?string {
            $d = $s['partia']['decyzja'] ?? null;
            if (!$d || (int) ($w['partia'] ?? 0) !== $s['partia']['nr'] || !in_array((string) ($w['wybor'] ?? ''), array_column($d['wybory'], 0), true)) return 'Ta sprawa jest już rozstrzygnięta.';
            zaplecze_decyduj($s, $t, (string) $w['wybor']);
            return null;
        },
    ];
    odpowiedz(['zaplecze' => zaplecze_przelicz($id, $zmiany[$akcja])]);
}
