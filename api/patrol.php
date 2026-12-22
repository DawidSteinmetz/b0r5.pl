<?php
// PATROL FLOTY (migracja 099): kolejka punktów trasy po stronie serwera.
//
// Dowódca floty trzyma Shift i klika punkty na mapie — każdy punkt dopisuje odcinek (mapa_patrol_punkt).
// Odcinek dłuższy niż strefa układu to skok w nadprzestrzeń (floty_rozkaz), krótszy — lot podświetlny (floty_lot).
// W każdym punkcie jednostki wychodzą ze skoku albo kończą lot, skanują (PATROL_SKAN_S) radarem i:
//  - jeśli jakaś nieznana jednostka jest na ścieżce podejścia (jej lot lub skok kończy się albo przechodzi w zasięgu
//    radaru punktu i zbliża się) — patrol staje, okręty ogłaszają żółty alarm (okrety_alarmy), kapitan (dowódca floty)
//    dostaje powiadomienie (powiadomienia, pokazywane na pulpicie przy odpytywaniu „scena”);
//  - jeśli nic — patrol rusza do następnego punktu.
// Postęp liczy patrol_aktualizuj() przy każdym odczycie ruchu flot (floty_aktualizuj_ruch) i przy odpytywaniu
// „scena” (patrol_tik), więc patrol trwa, gdy gracz zamknie mapę. Rozkazy idą w imieniu kapitana (patrol_jako).

declare(strict_types=1);

const PATROL_SKAN_S = 120;              // skan w punkcie patrolu (s)
const PATROL_PODEJSCIE_KM = 15000000.0; // w układzie: „podejście” = trasa kontaktu przechodzi tak blisko punktu (0,1 j.a.)
const PATROL_MAKS_PUNKTOW = 30;
const PATROL_POKAZ_ZAKONCZONY_S = 900;  // zakończony / anulowany patrol widać jeszcze przez 15 min

function patrol_dostepny(): bool
{
    return tabela_sql_dostepna('mapa_patrole') && tabela_sql_dostepna('mapa_patrole_punkty');
}

function patrol_konto(string $login): ?array
{
    foreach (uzytkownicy() as $u) if (mb_strtolower((string) ($u['login'] ?? '')) === mb_strtolower($login)) return $u;
    return null;
}

// Wykonuje $fn jako konto kapitana: ja() zwraca kapitana, blad() rzuca BladGry zamiast kończyć cudze żądanie.
function patrol_jako(string $login, callable $fn)
{
    $u = patrol_konto($login);
    if (!$u) throw new BladGry('Kapitan patrolu nie ma konta.');
    $poprzednie = [$GLOBALS['ja_zastepcze'] ?? null, $GLOBALS['blad_wyjatkiem'] ?? false];
    $GLOBALS['ja_zastepcze'] = $u;
    $GLOBALS['blad_wyjatkiem'] = true;
    try { return $fn($u); }
    finally { $GLOBALS['ja_zastepcze'] = $poprzednie[0]; $GLOBALS['blad_wyjatkiem'] = $poprzednie[1]; }
}

function patrol_jednostki(array $p): array
{
    $ids = json_decode((string) $p['jednostki_json'], true);
    return is_array($ids) ? array_values(array_filter(array_map('intval', $ids))) : [];
}

// Czy któraś z jednostek jest w skoku (także przed wejściem: obliczenia, obrót, lot do punktu skoku) albo w locie.
function patrol_w_ruchu(array $ids): bool
{
    if (!$ids) return false;
    $db = polaczenie_bazy();
    $m = implode(',', array_fill(0, count($ids), '?'));
    $q = $db->prepare("SELECT 1 FROM mapa_rozkazy_skokow_jednostki j JOIN mapa_rozkazy_skokow r ON r.id=j.rozkaz_id
        WHERE j.obiekt_id IN ($m) AND j.status='w_nadprzestrzeni' AND r.status='w_nadprzestrzeni' LIMIT 1");
    $q->execute($ids);
    if ($q->fetchColumn()) return true;
    if (!floty_lot_dostepny()) return false;
    $q = $db->prepare("SELECT 1 FROM mapa_obiekty WHERE id IN ($m) AND lot_do_utc IS NOT NULL LIMIT 1");
    $q->execute($ids);
    return (bool) $q->fetchColumn();
}

function patrol_powiadom(string $login, string $rodzaj, string $tytul, string $tresc, ?int $obiekt = null): void
{
    if (!tabela_sql_dostepna('powiadomienia') || $login === '' || str_ends_with($login, '(oficer)')) return;
    polaczenie_bazy()->prepare('INSERT INTO powiadomienia (konto_login, rodzaj, tytul, tresc, obiekt_id, utworzono_utc) VALUES (?,?,?,?,?,?)')
        ->execute([$login, $rodzaj, mb_substr($tytul, 0, 200), $tresc, $obiekt, czas_utc(czas_teraz())]);
}

function patrol_nazwa_floty(int $flotaId): string
{
    $q = polaczenie_bazy()->prepare('SELECT nazwa FROM mapa_floty WHERE id=?');
    $q->execute([$flotaId]);
    return (string) ($q->fetchColumn() ?: 'flota');
}

// Odległość punktu od odcinka (2D, dowolne jednostki).
function patrol_odl_odcinek(array $p, array $a, array $b): float
{
    $dx = $b[0] - $a[0]; $dy = $b[1] - $a[1];
    $d2 = $dx * $dx + $dy * $dy;
    $t = $d2 > 0 ? max(0.0, min(1.0, (($p[0] - $a[0]) * $dx + ($p[1] - $a[1]) * $dy) / $d2)) : 0.0;
    return hypot($p[0] - ($a[0] + $dx * $t), $p[1] - ($a[1] + $dy * $t));
}

// Czy kontakt (format obiektu mapy / radaru) jest na ścieżce podejścia do jednostki patrolu. Zwraca opis albo null.
// $j: x, y (pc), k (km od słońca albo null), zasieg (pc).
function patrol_podejscie(array $c, array $j, int $t): ?string
{
    $P = [(float) $j['x'], (float) $j['y']];
    $l = $c['podswietlny'] ?? null;
    if (is_array($l) && (int) ($l['do'] ?? 0) > $t) {
        $od = (int) ($l['od'] ?? $t); $do = (int) $l['do'];
        $f = $do > $od ? max(0.0, min(1.0, ($t - $od) / ($do - $od))) : 1.0;
        $wTymUkladzie = hypot((float) $c['x'] - $P[0], (float) $c['y'] - $P[1]) < LOT_W_UKLADZIE_PC;
        if ($wTymUkladzie && $j['k'] && isset($l['k0'], $l['k1'])) {
            $a = [$l['k0'][0] + ($l['k1'][0] - $l['k0'][0]) * $f, $l['k0'][1] + ($l['k1'][1] - $l['k0'][1]) * $f];
            $dTeraz = hypot($a[0] - $j['k'][0], $a[1] - $j['k'][1]);
            $dMin = patrol_odl_odcinek($j['k'], $a, $l['k1']);
            if ($dMin <= PATROL_PODEJSCIE_KM && $dMin < $dTeraz - 1000) return 'lot podświetlny w układzie, kurs na punkt patrolu (' . number_format($dTeraz / 1e6, 1, ',', ' ') . ' mln km)';
        } elseif (isset($l['x0'], $l['x1'])) {
            $a = [$l['x0'] + ($l['x1'] - $l['x0']) * $f, $l['y0'] + ($l['y1'] - $l['y0']) * $f];
            $dTeraz = hypot($a[0] - $P[0], $a[1] - $P[1]);
            $dMin = patrol_odl_odcinek($P, $a, [(float) $l['x1'], (float) $l['y1']]);
            if ($dMin <= (float) $j['zasieg'] && $dMin < $dTeraz - 0.001) return 'lot podświetlny, kurs w zasięg radaru (' . number_format($dTeraz, 2, ',', ' ') . ' pc)';
        }
    }
    $s = $c['lot'] ?? null; // skok w nadprzestrzeń (ruch w tle: przed wejściem albo zapowiedziany)
    if (is_array($s) && (int) ($s['eta'] ?? 0) > $t && isset($s['x'], $s['y'])
        && hypot((float) $s['x'] - $P[0], (float) $s['y'] - $P[1]) <= (float) $j['zasieg']
        && hypot((float) $c['x'] - $P[0], (float) $c['y'] - $P[1]) > LOT_W_UKLADZIE_PC) {
        return 'skok z wyjściem w zasięgu radaru';
    }
    return null;
}

// Nieznana jednostka: nie sojusznik, nie udostępniona, nie zidentyfikowana analizą; wróg albo bez rejestru / frakcji.
function patrol_nieznany(array $c): bool
{
    $r = $c['radar'] ?? [];
    if (($c['strona'] ?? '') === 'sojusznik' || !empty($r['udostepniony']) || !empty($r['zidentyfikowany'])) return false;
    if (($c['strona'] ?? '') === 'wrog') return true;
    if ((int) $c['id'] < 0) return trim((string) ($r['trasa'] ?? '')) === '';
    return in_array((string) ($r['frakcja'] ?? 'brak'), ['', 'brak'], true);
}

// Skan radaru jednostek patrolu w punkcie. Zwraca pierwsze wykrycie [opis, kontakt] albo null.
function patrol_skan(array $p, array $ids): ?array
{
    if (!$ids) return null;
    $u = patrol_konto((string) $p['kapitan_login']);
    if (!$u) return null;
    $u['rola'] = 'gracz'; // radar okrętów kapitana (także MG-dowódcy): bez podglądu galaktycznego
    $db = polaczenie_bazy();
    $t = czas_teraz();
    $dl = function_exists('mapa_dlugosc_dostepna') && mapa_dlugosc_dostepna() ? ',dlugosc_m' : '';
    $uk = floty_uklad_dostepny() ? ',uklad_kx,uklad_ky' : '';
    $m = implode(',', array_fill(0, count($ids), '?'));
    $rz = radar_dostepny() ? ',radar_zasieg_pc' : '';
    $q = $db->prepare("SELECT id,nazwa,x,y,planeta_id{$rz}{$dl}{$uk} FROM mapa_obiekty WHERE id IN ($m) AND aktywny=1 AND x IS NOT NULL");
    $q->execute($ids);
    $moje = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $o) {
        $moje[] = ['id' => (int) $o['id'], 'nazwa' => $o['nazwa'], 'x' => (float) $o['x'], 'y' => (float) $o['y'],
            'k' => $uk ? floty_poz_km($o, $t) : null, 'zasieg' => radar_dostepny() ? radar_zasieg($o) : 1.0];
    }
    if (!$moje) return null;
    $flota = array_flip($ids);
    $kontakty = function_exists('radar_kontakty') ? radar_kontakty($u, []) : [];
    foreach ($kontakty as $c) {
        if (isset($flota[(int) $c['id']]) || !patrol_nieznany($c)) continue;
        foreach ($moje as $j) {
            if (hypot((float) $c['x'] - $j['x'], (float) $c['y'] - $j['y']) > $j['zasieg']) continue;
            if ($opis = patrol_podejscie($c, $j, $t)) {
                return ["{$j['nazwa']}: nieznana jednostka „" . ($c['nazwa'] ?? '?') . "” — {$opis}",
                    ['id' => (int) $c['id'], 'nazwa' => $c['nazwa'] ?? null, 'x' => (float) $c['x'], 'y' => (float) $c['y'], 'opis' => $opis, 'wykryl' => $j['id']]];
            }
        }
    }
    // Wykryte skoki (szacowany punkt wyjścia w zasięgu radaru, przylot jeszcze przed nami).
    foreach (radar_wykrycia($u, $ids) as $w) {
        if ((int) $w['eta'] <= $t) continue;
        foreach ($moje as $j) {
            if (hypot($w['x'] - $j['x'], $w['y'] - $j['y']) > $j['zasieg'] + $w['margines']) continue;
            $opis = 'wykryty skok, szacowane wyjście w zasięgu radaru, przylot ' . sl_data_gry((int) $w['eta']);
            return ["{$j['nazwa']}: nieznana jednostka „{$w['nazwa']}” — {$opis}",
                ['id' => null, 'wykrycie' => $w['id'], 'nazwa' => $w['nazwa'], 'x' => $w['x'], 'y' => $w['y'], 'opis' => $opis, 'wykryl' => $j['id']]];
        }
    }
    return null;
}

function patrol_alarm(array $ids, string $poziom, string $powod, ?array $kontakt, string $kto): void
{
    if (!tabela_sql_dostepna('okrety_alarmy')) return;
    $q = polaczenie_bazy()->prepare("INSERT INTO okrety_alarmy (obiekt_id, poziom, powod, kontakt_json, ogloszono_utc, ogloszony_przez) VALUES (?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE poziom=IF(poziom='czerwony','czerwony',VALUES(poziom)), powod=VALUES(powod), kontakt_json=VALUES(kontakt_json),
            ogloszono_utc=VALUES(ogloszono_utc), ogloszony_przez=VALUES(ogloszony_przez)");
    foreach ($ids as $id) $q->execute([$id, $poziom, mb_substr($powod, 0, 400), $kontakt ? json_encode($kontakt, JSON_UNESCAPED_UNICODE) : null, czas_utc(czas_teraz()), $kto]);
}

// Wydaje rozkaz odcinka (skok albo lot podświetlny) w imieniu kapitana.
function patrol_wydaj(array $p, array $pk, array $ids): array
{
    $w = ['flota_id' => (int) $p['flota_id'], 'jednostki' => $ids, 'x' => (float) $pk['x'], 'y' => (float) $pk['y'], 'dolec' => 1];   // dolec: w studni doleć i skocz (tylko skok)
    if ($pk['kx'] !== null) { $w['kx'] = (float) $pk['kx']; $w['ky'] = (float) $pk['ky']; }
    return patrol_jako((string) $p['kapitan_login'], function (array $u) use ($w, $pk) {
        [, $odbiorcy] = floty_odbiorcy((string) $u['login'], $w);
        return $pk['rodzaj'] === 'skok' ? floty_rozkaz((string) $u['login'], $w) : floty_lot($odbiorcy, $w);
    });
}

function patrol_zakoncz(array $p, string $status, ?string $powod): void
{
    $db = polaczenie_bazy();
    $db->prepare('UPDATE mapa_patrole SET status=?, powod=?, zakonczono_utc=? WHERE id=?')->execute([$status, $powod, czas_utc(czas_teraz()), $p['id']]);
    if ($status === 'anulowany') $db->prepare("UPDATE mapa_patrole_punkty SET status='pominiety' WHERE patrol_id=? AND status='czeka'")->execute([$p['id']]);
}

// Jeden krok automatu patrolu (wywoływany pod blokadą zajety_do_utc). Kilka przejść naraz: nadrabia zaległości.
function patrol_krok(array $p): void
{
    $db = polaczenie_bazy();
    $ids = patrol_jednostki($p);
    $nazwa = patrol_nazwa_floty((int) $p['flota_id']);
    for ($i = 0; $i < 4; $i++) {
        $t = czas_teraz();
        if ($p['faza'] === 'w_drodze') {
            if (patrol_w_ruchu($ids)) return;
            $db->prepare("UPDATE mapa_patrole_punkty SET status='skan', dotarl_utc=? WHERE patrol_id=? AND nr=?")->execute([czas_utc($t), $p['id'], $p['nr']]);
            $db->prepare("UPDATE mapa_patrole SET faza='skan', skan_do_utc=? WHERE id=?")->execute([czas_utc($t + PATROL_SKAN_S), $p['id']]);
            return; // skan trwa PATROL_SKAN_S
        }
        if ($p['faza'] === 'skan') {
            if ($t < czas_z_utc((string) $p['skan_do_utc'])) return;
            $wynik = patrol_skan($p, $ids);
            if ($wynik) {
                [$opis, $kontakt] = $wynik;
                $db->prepare("UPDATE mapa_patrole_punkty SET status='wykryto', wynik=? WHERE patrol_id=? AND nr=?")->execute([mb_substr($opis, 0, 400), $p['id'], $p['nr']]);
                $db->prepare("UPDATE mapa_patrole SET status='alarm', faza='czeka', skan_do_utc=NULL, powod=? WHERE id=?")->execute([mb_substr($opis, 0, 400), $p['id']]);
                patrol_alarm($ids, 'zolty', "Patrol, punkt {$p['nr']}: {$opis}", $kontakt, 'patrol');
                patrol_powiadom((string) $p['kapitan_login'], 'alarm', "Żółty alarm — {$nazwa}",
                    "Patrol zatrzymany w punkcie {$p['nr']} (" . sl_data_gry($t) . "). {$opis}. Okręty ogłosiły żółty alarm.", $kontakt['wykryl'] ?? null);
                return;
            }
            $db->prepare("UPDATE mapa_patrole_punkty SET status='czysto', wynik='Skan: brak nieznanych jednostek na kursie podejścia.' WHERE patrol_id=? AND nr=?")->execute([$p['id'], $p['nr']]);
            $db->prepare("UPDATE mapa_patrole SET faza='czeka', skan_do_utc=NULL WHERE id=?")->execute([$p['id']]);
            $p['faza'] = 'czeka';
            continue;
        }
        // faza „czeka”: następny punkt albo koniec patrolu.
        $q = $db->prepare("SELECT * FROM mapa_patrole_punkty WHERE patrol_id=? AND nr>? AND status='czeka' ORDER BY nr LIMIT 1");
        $q->execute([$p['id'], $p['nr']]);
        $pk = $q->fetch(PDO::FETCH_ASSOC);
        if (!$pk) {
            patrol_zakoncz($p, 'zakonczony', 'Patrol przeszedł wszystkie punkty.');
            patrol_powiadom((string) $p['kapitan_login'], 'patrol', "Patrol zakończony — {$nazwa}", 'Skan we wszystkich punktach: brak nieznanych jednostek.');
            return;
        }
        if (patrol_w_ruchu($ids)) return; // jednostki dostały inny rozkaz — patrol czeka, aż skończą
        try {
            patrol_wydaj($p, $pk, $ids);
        } catch (BladGry $e) {
            $db->prepare("UPDATE mapa_patrole_punkty SET status='pominiety', wynik=? WHERE patrol_id=? AND nr=?")->execute([mb_substr($e->getMessage(), 0, 400), $p['id'], $pk['nr']]);
            patrol_zakoncz($p, 'anulowany', "Punkt {$pk['nr']}: " . $e->getMessage());
            patrol_powiadom((string) $p['kapitan_login'], 'patrol', "Patrol przerwany — {$nazwa}", "Komputer odrzucił odcinek do punktu {$pk['nr']}: " . $e->getMessage());
            return;
        }
        $db->prepare("UPDATE mapa_patrole_punkty SET status='w_drodze' WHERE patrol_id=? AND nr=?")->execute([$p['id'], $pk['nr']]);
        $db->prepare("UPDATE mapa_patrole SET faza='w_drodze', nr=? WHERE id=?")->execute([$pk['nr'], $p['id']]);
        return;
    }
}

function patrol_aktualizuj(): void
{
    static $trwa = false;
    if ($trwa || !patrol_dostepny()) return;
    $trwa = true;
    try {
        $db = polaczenie_bazy();
        $teraz = czas_utc(czas_teraz());
        foreach ($db->query("SELECT * FROM mapa_patrole WHERE status='trwa' ORDER BY id")->fetchAll(PDO::FETCH_ASSOC) as $p) {
            // Blokada: dwa równoległe żądania nie wydadzą tego samego rozkazu dwa razy.
            $z = $db->prepare("UPDATE mapa_patrole SET zajety_do_utc=? WHERE id=? AND status='trwa' AND (zajety_do_utc IS NULL OR zajety_do_utc < ?)");
            $z->execute([czas_utc(czas_teraz() + 60), $p['id'], $teraz]);
            if (!$z->rowCount()) continue;
            $s = $db->prepare('SELECT * FROM mapa_patrole WHERE id=?');
            $s->execute([$p['id']]);
            $p = $s->fetch(PDO::FETCH_ASSOC) ?: $p; // stan po blokadzie (inne żądanie mogło go właśnie przesunąć)
            try { patrol_krok($p); }
            catch (Throwable $e) { error_log('patrol ' . $p['id'] . ': ' . $e->getMessage()); }
            finally { $db->prepare('UPDATE mapa_patrole SET zajety_do_utc=NULL WHERE id=?')->execute([$p['id']]); }
        }
    } finally { $trwa = false; }
}

// Lekki tik z „scena” (co 6 s na każdym pulpicie): tylko gdy jakiś patrol trwa.
function patrol_tik(): void
{
    if (!patrol_dostepny()) return;
    try {
        if (!polaczenie_bazy()->query("SELECT 1 FROM mapa_patrole WHERE status='trwa' LIMIT 1")->fetchColumn()) return;
        floty_aktualizuj_ruch(); // domyka skoki i loty, potem patrol_aktualizuj()
    } catch (Throwable $e) { error_log('patrol_tik: ' . $e->getMessage()); }
}

// ---------- stan dla mapy ----------

function patrol_moze(array $u, array $p): bool
{
    return ($u['rola'] ?? '') === 'mg' || mb_strtolower((string) $p['kapitan_login']) === mb_strtolower((string) $u['login'])
        || floty_czy_dowodca((int) $p['flota_id'], (string) $u['login']);
}

function patrol_mapa(array $u): array
{
    if (!patrol_dostepny()) return ['patrole' => [], 'alarmy' => []];
    $db = polaczenie_bazy();
    $q = $db->prepare("SELECT * FROM mapa_patrole WHERE status IN ('trwa','alarm') OR zakonczono_utc > ? ORDER BY id");
    $q->execute([czas_utc(czas_teraz() - PATROL_POKAZ_ZAKONCZONY_S)]);
    $patrole = [];
    $ids = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $p) {
        if (!patrol_moze($u, $p)) continue;
        $jedn = patrol_jednostki($p);
        $ids = array_merge($ids, $jedn);
        $pq = $db->prepare('SELECT nr,x,y,kx,ky,rodzaj,status,wynik,dotarl_utc FROM mapa_patrole_punkty WHERE patrol_id=? ORDER BY nr');
        $pq->execute([$p['id']]);
        $patrole[] = ['id' => (int) $p['id'], 'flota_id' => (int) $p['flota_id'], 'flota' => patrol_nazwa_floty((int) $p['flota_id']),
            'jednostki' => $jedn, 'kapitan' => $p['kapitan_login'], 'status' => $p['status'], 'faza' => $p['faza'], 'nr' => (int) $p['nr'],
            'skan_do' => $p['skan_do_utc'] ? czas_z_utc((string) $p['skan_do_utc']) : null, 'powod' => $p['powod'],
            'punkty' => array_map(static fn($r) => ['nr' => (int) $r['nr'], 'x' => (float) $r['x'], 'y' => (float) $r['y'],
                'k' => $r['kx'] !== null ? [(float) $r['kx'], (float) $r['ky']] : null, 'rodzaj' => $r['rodzaj'], 'status' => $r['status'],
                'wynik' => $r['wynik'], 'dotarl' => $r['dotarl_utc'] ? czas_z_utc((string) $r['dotarl_utc']) : null], $pq->fetchAll(PDO::FETCH_ASSOC))];
    }
    return ['patrole' => $patrole, 'alarmy' => patrol_alarmy($u, $ids)];
}

// Alarmy okrętów, które konto widzi jako dowódca (jednostki jego flot i patroli; MG — wszystkie).
function patrol_alarmy(array $u, array $ids = []): array
{
    if (!tabela_sql_dostepna('okrety_alarmy')) return [];
    $db = polaczenie_bazy();
    if (!$db->query('SELECT 1 FROM okrety_alarmy LIMIT 1')->fetchColumn()) return [];
    if (($u['rola'] ?? '') !== 'mg') {
        $ids = array_merge($ids, array_map(fn($r) => (int) $r['obiekt_id'], floty_moje_jednostki((string) $u['login'])));
        if (!$ids) return [];
        $q = $db->prepare('SELECT a.*, o.nazwa FROM okrety_alarmy a JOIN mapa_obiekty o ON o.id=a.obiekt_id WHERE a.obiekt_id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')');
        $q->execute(array_values(array_unique($ids)));
    } else $q = $db->query('SELECT a.*, o.nazwa FROM okrety_alarmy a JOIN mapa_obiekty o ON o.id=a.obiekt_id');
    return array_map(static fn($a) => ['obiekt_id' => (int) $a['obiekt_id'], 'nazwa' => $a['nazwa'], 'poziom' => $a['poziom'], 'powod' => $a['powod'],
        'kontakt' => $a['kontakt_json'] ? json_decode((string) $a['kontakt_json'], true) : null, 'od' => czas_z_utc((string) $a['ogloszono_utc'])], $q->fetchAll(PDO::FETCH_ASSOC));
}

function patrol_wczytaj(int $id, array $u): array
{
    $q = polaczenie_bazy()->prepare('SELECT * FROM mapa_patrole WHERE id=?');
    $q->execute([$id]);
    $p = $q->fetch(PDO::FETCH_ASSOC);
    if (!$p) blad('Nie ma takiego patrolu.', 404);
    if (!patrol_moze($u, $p)) blad('Nie dowodzisz tym patrolem.', 403);
    return $p;
}

// ---------- akcje ----------

function obsluz_patrol(string $akcja, bool $post): void
{
    $akcje = ['mapa_patrol', 'mapa_patrol_punkt', 'mapa_patrol_cofnij', 'mapa_patrol_anuluj', 'mapa_patrol_wznow', 'mapa_alarm_odwolaj',
        'powiadomienia', 'powiadomienia_przeczytane'];
    if (!in_array($akcja, $akcje, true)) return;
    $u = wymagaj_logowania();
    if (str_starts_with($akcja, 'powiadomienia')) {
        if (!tabela_sql_dostepna('powiadomienia')) odpowiedz(['powiadomienia' => []]);
        $db = polaczenie_bazy();
        if ($akcja === 'powiadomienia_przeczytane') {
            if (!$post) blad('Zła metoda.', 405);
            $ids = array_values(array_filter(array_map('intval', (array) (wejscie()['id'] ?? []))));
            if ($ids) $db->prepare('UPDATE powiadomienia SET przeczytano_utc=? WHERE LOWER(konto_login)=LOWER(?) AND przeczytano_utc IS NULL AND id IN ('
                . implode(',', array_fill(0, count($ids), '?')) . ')')->execute([czas_utc(czas_teraz()), (string) $u['login'], ...$ids]);
            odpowiedz(['ok' => true]);
        }
        odpowiedz(['powiadomienia' => powiadomienia_nowe($u)]);
    }
    if (!patrol_dostepny()) blad('Zaimportuj jeszcze api/migracje/099_patrole.sql.');
    floty_aktualizuj_ruch();
    $db = polaczenie_bazy();
    switch ($akcja) {
        case 'mapa_patrol':
            odpowiedz(patrol_mapa($u));

        case 'mapa_patrol_punkt':
            // Shift+klik na mapie: dopisz punkt do patrolu floty (nowy patrol, jeśli flota żadnego nie ma).
            if (!$post) blad('Zła metoda.', 405);
            $w = wejscie();
            [$flotaId, $ids] = floty_odbiorcy((string) $u['login'], $w);
            $x = $w['x'] ?? null; $y = $w['y'] ?? null;
            if (!is_numeric($x) || !is_numeric($y)) blad('Wskaż punkt na mapie.');
            $x = round((float) $x, 3); $y = round((float) $y, 3);
            if (abs($x) > 1000000 || abs($y) > 1000000) blad('Współrzędne wykraczają poza zakres mapy.');
            $k = is_numeric($w['kx'] ?? null) && is_numeric($w['ky'] ?? null) ? [round((float) $w['kx'], 1), round((float) $w['ky'], 1)] : null;
            $pl = floty_planeta_w_punkcie($x, $y);
            if ($pl && !mapa_planeta_widoczna($pl, $u)) blad('Nie masz dostępu do wskazanego obszaru.', 403);
            if ($pl && !$k && ($wsp = floty_wsp_planety($pl))) [$x, $y] = $wsp;
            $q = $db->prepare("SELECT * FROM mapa_patrole WHERE flota_id=? AND status IN ('trwa','alarm') ORDER BY id DESC LIMIT 1");
            $q->execute([$flotaId]);
            $p = $q->fetch(PDO::FETCH_ASSOC);
            if (!$p) {
                $db->prepare("INSERT INTO mapa_patrole (flota_id, jednostki_json, kapitan_login, status, faza, nr, utworzono_utc) VALUES (?,?,?,'trwa','czeka',0,?)")
                    ->execute([$flotaId, json_encode($ids), (string) $u['login'], czas_utc(czas_teraz())]);
                $q->execute([$flotaId]);
                $p = $q->fetch(PDO::FETCH_ASSOC);
            }
            // Początek odcinka: poprzedni punkt albo miejsce pierwszej jednostki (w układzie: km od słońca).
            $q = $db->prepare('SELECT nr,x,y,kx,ky FROM mapa_patrole_punkty WHERE patrol_id=? ORDER BY nr DESC LIMIT 1');
            $q->execute([$p['id']]);
            $ost = $q->fetch(PDO::FETCH_ASSOC);
            if ($ost) { $px = (float) $ost['x']; $py = (float) $ost['y']; $pk = $ost['kx'] !== null ? [(float) $ost['kx'], (float) $ost['ky']] : null; $nr = (int) $ost['nr'] + 1; }
            else {
                $q = $db->prepare('SELECT x,y,planeta_id' . (floty_uklad_dostepny() ? ',uklad_kx,uklad_ky' : '') . ' FROM mapa_obiekty WHERE id=?');
                $q->execute([$ids[0]]);
                $o = $q->fetch(PDO::FETCH_ASSOC) ?: ['x' => $x, 'y' => $y];
                $px = (float) $o['x']; $py = (float) $o['y']; $pk = floty_uklad_dostepny() ? floty_poz_km($o, czas_teraz()) : null; $nr = 1;
            }
            if ($nr > PATROL_MAKS_PUNKTOW) blad('Patrol ma już ' . PATROL_MAKS_PUNKTOW . ' punktów.');
            $pc = hypot($x - $px, $y - $py);
            if ($pc < 0.0005 && (!$k || ($pk && hypot($k[0] - $pk[0], $k[1] - $pk[1]) < 1000))) blad('Ten punkt pokrywa się z poprzednim.');
            $rodzaj = $pc >= LOT_W_UKLADZIE_PC ? 'skok' : 'lot';
            $db->prepare("INSERT INTO mapa_patrole_punkty (patrol_id, nr, x, y, kx, ky, rodzaj) VALUES (?,?,?,?,?,?,?)")
                ->execute([$p['id'], $nr, $x, $y, $k[0] ?? null, $k[1] ?? null, $rodzaj]);
            patrol_aktualizuj(); // flota stoi: pierwszy odcinek rusza od razu
            odpowiedz(['ok' => true, 'patrol_id' => (int) $p['id'], 'nr' => $nr, 'rodzaj' => $rodzaj] + patrol_mapa($u));

        case 'mapa_patrol_cofnij':
            // Usuwa ostatni punkt, do którego flota jeszcze nie ruszyła.
            if (!$post) blad('Zła metoda.', 405);
            $p = patrol_wczytaj((int) (wejscie()['patrol_id'] ?? 0), $u);
            $q = $db->prepare("SELECT MAX(nr) FROM mapa_patrole_punkty WHERE patrol_id=? AND status='czeka'");
            $q->execute([$p['id']]);
            $nr = (int) $q->fetchColumn();
            if (!$nr) blad('Nie ma punktu do cofnięcia — flota leci już do ostatniego.');
            $db->prepare('DELETE FROM mapa_patrole_punkty WHERE patrol_id=? AND nr=?')->execute([$p['id'], $nr]);
            odpowiedz(['ok' => true] + patrol_mapa($u));

        case 'mapa_patrol_anuluj':
            // Kolejne punkty przepadają; trwający skok albo lot kończy się normalnie (przerwać go można osobno).
            if (!$post) blad('Zła metoda.', 405);
            $p = patrol_wczytaj((int) (wejscie()['patrol_id'] ?? 0), $u);
            if (!in_array($p['status'], ['trwa', 'alarm'], true)) blad('Ten patrol już się zakończył.');
            patrol_zakoncz($p, 'anulowany', 'Patrol odwołany przez ' . $u['login'] . '.');
            odpowiedz(['ok' => true] + patrol_mapa($u));

        case 'mapa_patrol_wznow':
            // Po alarmie: dalej do kolejnych punktów (alarm okrętów zostaje, dopóki kapitan go nie odwoła).
            if (!$post) blad('Zła metoda.', 405);
            $p = patrol_wczytaj((int) (wejscie()['patrol_id'] ?? 0), $u);
            if ($p['status'] !== 'alarm') blad('Patrol nie jest zatrzymany alarmem.');
            $db->prepare("UPDATE mapa_patrole SET status='trwa', faza='czeka', powod=NULL WHERE id=?")->execute([$p['id']]);
            patrol_aktualizuj();
            odpowiedz(['ok' => true] + patrol_mapa($u));

        case 'mapa_alarm_odwolaj':
            if (!$post) blad('Zła metoda.', 405);
            if (!tabela_sql_dostepna('okrety_alarmy')) blad('Brak migracji 099.');
            $w = wejscie();
            $ids = array_values(array_filter(array_map('intval', (array) ($w['jednostki'] ?? [$w['obiekt_id'] ?? 0]))));
            if (!$ids) blad('Wskaż okręt.');
            if (($u['rola'] ?? '') !== 'mg') {
                $moje = array_flip(array_map(fn($r) => (int) $r['obiekt_id'], floty_moje_jednostki((string) $u['login'])));
                foreach ($ids as $id) if (!isset($moje[$id])) blad('Alarm odwołuje kapitan okrętu albo dowództwo.', 403);
            }
            $db->prepare('DELETE FROM okrety_alarmy WHERE obiekt_id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')')->execute($ids);
            odpowiedz(['ok' => true] + patrol_mapa($u));
    }
}

function powiadomienia_nowe(array $u, int $limit = 10): array
{
    if (!tabela_sql_dostepna('powiadomienia')) return [];
    $q = polaczenie_bazy()->prepare('SELECT id, rodzaj, tytul, tresc, obiekt_id, utworzono_utc FROM powiadomienia
        WHERE LOWER(konto_login)=LOWER(?) AND przeczytano_utc IS NULL ORDER BY id DESC LIMIT ' . max(1, min(50, $limit)));
    $q->execute([(string) ($u['login'] ?? '')]);
    return array_map(static fn($r) => ['id' => (int) $r['id'], 'rodzaj' => $r['rodzaj'], 'tytul' => $r['tytul'], 'tresc' => $r['tresc'],
        'obiekt_id' => $r['obiekt_id'] !== null ? (int) $r['obiekt_id'] : null, 'kiedy' => czas_z_utc((string) $r['utworzono_utc'])], $q->fetchAll(PDO::FETCH_ASSOC));
}
