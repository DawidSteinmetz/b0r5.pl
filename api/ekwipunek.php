<?php
// Wspólny ekwipunek Śledztw i Desantu (SQL 080, migracja 160; narzedzia/misje/PROJEKT.md, sekcja 23).
// Rzeczy, magazynki, plecak i schowek w tym samym formacie co na wyprawach, więc odpowiedź czyta ten sam rdzeń
// (js/rdzen/misje/sprzet.js, ubior.js) przez gospodarza gry (js/rdzen/misje/gospodarz.js). Widok rzeczy liczą funkcje wypraw.
//
//   GET/POST api/?a=ekwipunek {gra: 'sledztwa'|'desant', w}   baza z nosicielami; przy pierwszym wejściu z wyposażeniem startowym
//     Śledztwa: w = login detektywa (bez w: własny), nosiciele droid i agent. Desant: w = id okrętu, nosiciele = żołnierze garnizonu.
//
// Zapis zmian (zdarzenia rdzenia: wez, odloz, magazynek, ubierz, plecak…) przyjdzie w następnym kroku jako ekwipunek_zapis.

const EKWIPUNEK_GRY = ['sledztwa', 'desant'];
// Szafki bazy na początku: [typ, sztuk, magazynków na sztukę (pierwszy w środku)], jak WYPRAWY_SZAFKI.
const EKWIPUNEK_SZAFKI = [
    'sledztwa' => [['pistolet_blastech', 2, 3], ['wibronoz', 1, 0], ['lornetka', 1, 0], ['skaner', 1, 0], ['ladowarka_sloneczna', 1, 0]],
    'desant' => [['karabin_blastech', 12, 3], ['pistolet_blastech', 4, 2], ['wibronoz', 12, 0], ['lornetka', 2, 0], ['skaner', 2, 0]],
];
// Nosiciele tworzeni z bazą: klucz => [rola, imię, rzeczy z szafki na start].
const EKWIPUNEK_NOSICIELE = [
    'sledztwa' => ['agent' => ['agent', 'Agent', ['pistolet_blastech', 'wibronoz']], 'droid' => ['droid', 'DT-4', ['skaner']]],
    'desant' => [],
];

function ekwipunek_dostepny(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT 1 FROM ekwipunek_bazy b JOIN ekwipunek_nosiciele n ON n.baza_id=b.id JOIN ekwipunek_rzeczy r ON r.baza_id=b.id LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Kto widzi bazę. Śledztwa: detektyw swoje biuro, MG każde. Desant: każdy z załogi okrętu (desant_rola), MG każdy okręt.
function ekwipunek_wlasciciel(array $u, string $gra, $w): string
{
    $login = (string) $u['login']; $mg = ($u['rola'] ?? '') === 'mg';
    if ($gra === 'sledztwa') {
        $w = $w === null || $w === '' ? $login : (string) $w;
        if (mb_strtolower($w) !== mb_strtolower($login) && !$mg) blad('To nie twoje biuro.', 403);
        if (!$mg && !sl_detektyw(polaczenie_bazy(), $login)) blad('To konto nie prowadzi śledztw.', 403);
        return $w;
    }
    $okret = (int) $w;
    if ($okret <= 0) blad('Brak okrętu.');
    if (desant_rola($u, $okret) === null) blad('Nie należysz do załogi tego okrętu.', 403);
    return (string) $okret;
}

function ekwipunek_wloz(PDO $db, int $baza, string $typ, ?int $nosiciel = null, ?int $w = null): int
{
    $s = WYPRAWY_RZECZY[$typ] ?? null;
    $db->prepare('INSERT INTO ekwipunek_rzeczy (baza_id, typ, miejsce, nosiciel_id, w_id, energia) VALUES (?,?,?,?,?,?)')
        ->execute([$baza, $typ, $nosiciel ? 'postac' : 'szafka', $nosiciel, $w, isset($s['poj']) ? $s['poj'] : null]);
    return (int) $db->lastInsertId();
}

// Baza z wyposażeniem startowym. Tworzy ją pierwsze wejście; drugi równoległy zapis trafia na UNIQUE i czyta gotową.
function ekwipunek_baza(string $gra, string $wl): array
{
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT * FROM ekwipunek_bazy WHERE gra=? AND wlasciciel=?');
    $q->execute([$gra, $wl]);
    if ($b = $q->fetch(PDO::FETCH_ASSOC)) return $b;
    try {
        wyprawa_transakcja(function (PDO $db) use ($gra, $wl) {
            $db->prepare('INSERT INTO ekwipunek_bazy (gra, wlasciciel, utworzono_utc) VALUES (?,?,UTC_TIMESTAMP())')->execute([$gra, $wl]);
            $id = (int) $db->lastInsertId();
            $wolne = [];                                           // typ => [id broni] w szafce, do wydania nosicielom
            foreach (EKWIPUNEK_SZAFKI[$gra] as [$typ, $ile, $magi]) for ($i = 0; $i < $ile; $i++) {
                $r = ekwipunek_wloz($db, $id, $typ); $wolne[$typ][] = $r;
                $mag = WYPRAWY_RZECZY[$typ]['mag'] ?? null;
                if ($mag && isset(WYPRAWY_RZECZY[$mag])) for ($m = 0; $m < $magi; $m++) ekwipunek_wloz($db, $id, $mag, null, $m === 0 ? $r : null);
            }
            $plecak = json_encode(WYPRAWY_PLECAK, JSON_UNESCAPED_UNICODE);
            foreach (EKWIPUNEK_NOSICIELE[$gra] as $klucz => [$rola, $imie, $daj]) {
                $db->prepare('INSERT INTO ekwipunek_nosiciele (baza_id, klucz, rola, imie, plecak, zapisano_utc) VALUES (?,?,?,?,?,UTC_TIMESTAMP())')->execute([$id, $klucz, $rola, $imie, $plecak]);
                $n = (int) $db->lastInsertId();
                foreach ($daj as $typ) if ($r = array_shift($wolne[$typ])) $db->prepare("UPDATE ekwipunek_rzeczy SET miejsce='postac', nosiciel_id=? WHERE baza_id=? AND (id=? OR w_id=?)")->execute([$n, $id, $r, $r]);
            }
        });
    } catch (PDOException $e) { if (($e->errorInfo[1] ?? 0) !== 1062) throw $e; }
    $q->execute([$gra, $wl]);
    return $q->fetch(PDO::FETCH_ASSOC);
}

// Rzeczy bazy w układzie wyprawy_rzeczy (postac_id = nosiciel), żeby liczyły je funkcje widoku wypraw.
function ekwipunek_rzeczy(int $baza): array
{
    $q = polaczenie_bazy()->prepare('SELECT * FROM ekwipunek_rzeczy WHERE baza_id=? ORDER BY id');
    $q->execute([$baza]);
    $R = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $r['krysztaly'] = $r['krysztaly'] === null ? null : json_decode($r['krysztaly'], true);
        foreach (['id', 'nosiciel_id', 'w_id'] as $k) $r[$k] = $r[$k] === null ? null : (int) $r[$k];
        $r['postac_id'] = $r['nosiciel_id'];
        $r['energia'] = $r['energia'] === null ? null : (float) $r['energia'];
        $R[$r['id']] = $r;
    }
    return $R;
}

function ekwipunek_widok(array $b): array
{
    $db = polaczenie_bazy(); $R = ekwipunek_rzeczy((int) $b['id']);
    $q = $db->prepare('SELECT * FROM ekwipunek_nosiciele WHERE baza_id=? ORDER BY id');
    $q->execute([$b['id']]);
    $nos = [];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $n) {
        $id = (int) $n['id']; $plecak = (json_decode((string) $n['plecak'], true) ?: []) + WYPRAWY_PLECAK;
        $nos[] = ['id' => $id, 'klucz' => $n['klucz'], 'rola' => $n['rola'], 'imie' => $n['imie'], 'wyglad' => $n['wyglad'] === null ? null : json_decode($n['wyglad'], true),
            'stan' => $n['stan'], 'rany' => (int) $n['rany'], 'krytyczne' => (int) $n['krytyczne'], 'plecak' => wyprawa_bez_null($plecak),
            'rzeczy' => wyprawa_rzeczy_gdzie($R, fn($r) => $r['postac_id'] === $id)];
    }
    return ['gra' => $b['gra'], 'w' => $b['wlasciciel'], 'zmiana' => (int) $b['zmiana'],
        'schowek' => (json_decode((string) $b['schowek'], true) ?: []) + WYPRAWY_SCHOWEK, 'nosiciele' => $nos,
        'szafki' => wyprawa_rzeczy_gdzie($R, fn($r) => $r['miejsce'] === 'szafka' || $r['miejsce'] === 'stojak'),
        'ziemia' => wyprawa_rzeczy_gdzie($R, fn($r) => $r['miejsce'] === 'ziemia')];
}

function obsluz_ekwipunek(string $akcja, bool $post): void
{
    if ($akcja !== 'ekwipunek') return;
    $u = wymagaj_logowania();
    if (!ekwipunek_dostepny()) blad('Ekwipunek ruszy po aktualizacji bazy (SQL 080).', 503);
    $we = $post ? wejscie() : $_GET;
    $gra = (string) ($we['gra'] ?? '');
    if (!in_array($gra, EKWIPUNEK_GRY, true)) blad('Nieznana gra.');
    $wl = ekwipunek_wlasciciel($u, $gra, $we['w'] ?? null);
    odpowiedz(ekwipunek_widok(ekwipunek_baza($gra, $wl)));
}
