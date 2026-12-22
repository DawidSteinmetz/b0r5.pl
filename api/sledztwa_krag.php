<?php
// Krąg sprawy w Śledztwach: 12 osób z własną wiedzą (narzedzia/npc/PROJEKT.md, sekcja 2a; SQL 085, migracja 165).
// Dwunasta to zawsze poszukiwany albo podejrzany (postać A). Gracz nie musi znaleźć i przekonać wszystkich, ale wszyscy są w grze.
// Powstaje razem ze sprawą (sledztwo_zapisz), a w sprawach sprzed SQL 085 przy pierwszej rozmowie. Zapis we wspólnych
// tabelach npc_relacje i npc_wiedza (gra 'sledztwa', zakres = id sprawy, osoba = sledztwo_postacie.id).
//
// Wiedza: zdania z chęcią 1–3 (1 chętnie, 2 średnio, 3 niechętnie: dopiero po udanym teście) i kilkoma wersjami wypowiedzi.
// Do rozmowy trafia tak jak dotychczasowe fakty (sl_fakty_rozmowcy, „CO WIESZ O SPRAWIE”), więc działają ujawnianie po
// teście, notatnik z tropami i odpowiedzi bez AI.

declare(strict_types=1);

const SLEDZTWO_KRAG = 12;
// Relacje osób pobocznych z poszukiwanym: [rodzaj ({m|k} wg płci tej osoby), jawna, chęć zdania o relacji, zdania o A].
// W zdaniach: {A} imię i nazwisko A, {go}/{jego}/{byl}/{a} formy A; {eś|aś} wg płci wiedzącego (sl_rodzaj).
const SLEDZTWO_KRAG_RELACJE = [
    ['szef{|owa}', 1, [
        [1, 'praca', 'Wiesz, że {A} pracował{a} u ciebie i ostatnio się spóźniał{a}; pokłóciliście się o to.', ['{A}? Pracował{a} u mnie. Ostatnio ciągle się spóźniał{a}, pokłóciliśmy się.', 'Mój pracownik. Spóźnialski ostatnio, było o to trochę krzyku.']],
        [2, 'klopoty', 'Wiesz, że {A} wziął{ęła} od ciebie zaliczkę i jej nie odrobił{a}.', ['Wisi mi zaliczkę, której nie odrobił{a}.', 'Dał{em|am} zaliczkę, a {go} nie ma. Tyle wiem.']]]],
    ['koleg{a|anka} z pracy', 1, [
        [1, 'praca', 'Wiesz, że {A} narzekał{a} ostatnio na szefa i na pieniądze.', ['Narzekał{a} ostatnio na szefa. I na kasę, jak wszyscy.', '{A}? Psioczył{a} na szefa, że płaci grosze.']],
        [2, 'gdzie', 'Wiesz, że {A} po zmianie chodził{a} zawsze w to samo miejsce: {M1}.', ['Po robocie zawsze szedł{szła} w to samo miejsce — {M1}. Jak w zegarku.', 'Jak skończył{a} zmianę, to prosto tam, gdzie zawsze. {M1}, jak dobrze pamiętam.']]]],
    ['sąsiad{|ka}', 1, [
        [3, 'gdzie', 'Wiesz, gdzie {A} mieszka: {M1}.', ['Mieszka niedaleko mnie… {M1}. Ale nie mówił{em|am} tego.', 'Dobra. {M1}. Tam {go} szukaj.']],
        [1, 'okolica', 'Wiesz, że {A} od kilku dni nie wraca do siebie na noc.', ['Od paru dni nie wraca na noc. Słyszał{bym|abym}.', 'U {go} cisza od kilku nocy.']]]],
    ['wierzyciel{|ka}', 0, [
        [2, 'klopoty', 'Wiesz, że {A} jest ci winien pieniądze i unika cię.', ['Jest mi winien kredyty. I unika mnie, sprytnie.', 'Wisi mi kasę. Jak {go} znajdziesz, daj znać.']],
        [3, 'gdzie', 'Wiesz, że {A} ostatnio kręcił{a} się koło: {M3}.', ['Moi ludzie widzieli {go} w okolicy — {M3}, o ile się nie mylą.', 'Ostatnio podobno kręcił{a} się przy {M3}. Sprawdzał{em|am}, ale się rozminęliśmy.']]]],
    ['informator{|ka}', 0, [
        [3, 'gdzie', 'Wiesz, że {A} ma swoje miejsce na przeczekanie: {M7}. [UKRYWASZ to — powiesz tylko złamany: groźbą, blefem albo dobrą wymianą]', ['Ma kryjówkę. {M7}. I nie ode mnie to wiesz, jasne?', 'Dobra, niech stracę. Jak się chowa, to w {M7}.']],
        [2, 'kto', 'Wiesz, że {A} ostatnio dużo rozmawiał{a} z kimś obcym, nietutejszym.', ['Gadał{a} ostatnio z kimś nietutejszym. Nie znam gościa.', 'Widział{em|am} {go} z obcym. Nie z naszych poziomów.']]]],
    ['kumpel{|a} od sabaka', 1, [
        [1, 'nawyk', 'Wiesz, że {A} grał{a} z tobą w sabaka i ostatnio przegrywał{a}.', ['Graliśmy w sabaka. Ostatnio szło {mu} fatalnie.', 'Przegrywał{a} ostatnio w sabaka. Dużo.']],
        [2, 'klopoty', 'Wiesz, że {A} grał{a} ostatnio na kredyt.', ['Grał{a} na kredyt. To się źle kończy.', 'Pod koniec stawiał{a} na krechę.']]]],
    ['właściciel{|ka} mieszkania', 1, [
        [2, 'gdzie', 'Wiesz, że {A} wynajmuje od ciebie kąt: {M1}, i zalega z czynszem.', ['Wynajmuje u mnie kąt, {M1}. I zalega z czynszem, żebyś wiedział.', 'Mój lokator, tak. {M1}. Za ostatni miesiąc dalej nie zapłacone.']],
        [1, 'okolica', 'Wiesz, że {A} wychodził{a} ostatnio w nocy.', ['Wychodził{a} nocami. Słyszał{em|am} drzwi.', 'Nocne wyjścia. Codziennie.']]]],
    ['dawn{y|a} wspólni{k|czka}', 0, [
        [3, 'klopoty', 'Wiesz, że {A} zostawił{a} cię kiedyś z długiem po wspólnym kursie.', ['Zostawił{a} mnie z długiem po kursie. Nie zapominam.', 'Robiliśmy razem kursy. Został{em|am} z długiem.']],
        [2, 'kto', 'Wiesz, że {A} szukał{a} ostatnio pilota albo statku.', ['Pytał{a} o pilota. Albo statek, wszystko jedno.', 'Szukał{a} transportu z księżyca.']]]],
    ['barman{|ka} z {jego} baru', 1, [
        [1, 'gdzie', 'Wiesz, że {A} przesiadywał{a} u ciebie w barze, zwykle wieczorem.', ['Siedział{a} tu wieczorami. Zawsze ten sam stolik.', 'Stały gość. Wieczorami.']],
        [2, 'kto', 'Wiesz, że {A} ostatnio pił{a} z kimś, kto płacił za oboje.', ['Ostatnio ktoś stawiał {mu} drinki.', 'Pił{a} z kimś, kto płacił. Nie znam.']]]],
    ['był{y|a} partner{|ka}', 0, [
        [2, 'nawyk', 'Wiesz o {A} rzeczy, które zna tylko bliska osoba: boi się patroli i zawsze ma plan ucieczki.', ['Boi się patroli. I zawsze ma plan ucieczki.', 'Znam {go}. Zawsze ma drugie wyjście.']],
        [3, 'gdzie', 'Wiesz, dokąd {A} uciekał{a}, gdy było źle: {M7}.', ['Kiedyś, jak było źle, chował{a} się w {M7}. Może dalej tak robi.', 'Dobra… {M7}. Tam zawsze uciekał{a}.']]]],
];
// Zdania o relacjach wewnątrz kręgu (plotka o konflikcie): [kto wie: rodzaj, o kim: rodzaj, chęć, zdanie, wersje].
const SLEDZTWO_KRAG_PLOTKI = [
    ['koleg{a|anka} z pracy', 'szef{|owa}', 1, 'Wiesz, że {X} wkurzył{xa} się ostatnio na {A} i {go} zwyzywał{xa}.', ['{X} wkurzył{xa} się ostatnio na {A}. Zwyzywał{xa} {go} przy wszystkich.', 'Było ostro: {X} zwyzywał{xa} {A}.']],
    ['barman{|ka} z {jego} baru', 'wierzyciel{|ka}', 2, 'Wiesz, że {X} pytał{xa} u ciebie o {A}.', ['{X} był{xa} tu i pytał{xa} o {A}.', 'Nie tylko ty pytasz. {X} też.']],
    ['sąsiad{|ka}', 'właściciel{|ka} mieszkania', 1, 'Wiesz, że {X} dobijał{xa} się do drzwi {A}.', ['{X} dobijał{xa} się do {jego} drzwi.', 'Słyszał{em|am}, jak {X} walił{xa} w drzwi.']],
];

function sl_krag_dostepny(PDO $db): bool
{
    static $jest = null;
    if ($jest === null) {
        try { $db->query('SELECT 1 FROM npc_relacje r JOIN npc_wiedza w ON w.zakres_id=r.zakres_id LIMIT 0'); $jest = true; }
        catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Formy A ({a}, {go}, {jego}, {mu}, {byl}) i płeć osoby ({x|y}) w szablonach.
function sl_krag_formy(string $t, array $a, string $plecKto, ?array $x = null): string
{
    $k = ($a['plec'] ?? 'm') === 'k';
    $imie = trim($a['imie'] . ' ' . ($a['nazwisko'] ?? ''));
    $t = strtr($t, ['{A}' => $imie, '{a}' => $k ? 'a' : '', '{go}' => $k ? 'ją' : 'go', '{jego}' => $k ? 'jej' : 'jego', '{mu}' => $k ? 'jej' : 'mu']);
    $t = str_replace(['wziął{ęła}', 'szedł{szła}'], [$k ? 'wzięła' : 'wziął', $k ? 'szła' : 'szedł'], $t);
    if ($x) {
        $xk = ($x['plec'] ?? 'm') === 'k';
        $t = strtr($t, ['{X}' => trim($x['imie'] . ' ' . ($x['nazwisko'] ?? '')), '{xa}' => $xk ? 'a' : '']);
    }
    // {m|k} zostaje dla płci wiedzącego, gdy to forma czasownika z {eś|aś}; rodzaje relacji rozwiązuje wywołujący.
    return $t;
}

// Rodzaj relacji wg płci osoby: „koleg{a|anka} z pracy” → „kolega z pracy” albo „koleżanka z pracy”.
function sl_krag_rodzaj(string $r, string $plec, array $a): string
{
    $r = sl_krag_formy($r, $a, $plec);
    return preg_replace_callback('/\{([^{}|]*)\|([^{}|]*)\}/u', fn($m) => $plec === 'k' ? $m[2] : $m[1], $r);
}

// Tworzy krąg, jeśli sprawa go jeszcze nie ma. Zwraca false bez SQL 085 albo bez osoby A.
function sl_krag_sprawy(PDO $db, int $sid): bool
{
    if (!sl_krag_dostepny($db)) return false;
    $q = $db->prepare("SELECT COUNT(*) FROM npc_relacje WHERE gra='sledztwa' AND zakres_id=?");
    $q->execute([$sid]);
    if ((int) $q->fetchColumn() > 0) return true;
    $q = $db->prepare("SELECT * FROM sledztwo_postacie WHERE sledztwo_id=? ORDER BY FIELD(kod, 'A', 'B', 'Z', 'S', 'W', 'V') = 0, FIELD(kod, 'A', 'B', 'Z', 'S', 'W', 'V'), id");
    $q->execute([$sid]);
    $os = $q->fetchAll();
    if (!$os || $os[0]['kod'] !== 'A') return false;
    $a = $os[0];
    $krag = array_slice($os, 0, SLEDZTWO_KRAG);
    $q = $db->prepare('SELECT faza_nr, nazwa FROM sledztwo_miejsca WHERE sledztwo_id=? ORDER BY faza_nr');
    $q->execute([$sid]);
    $M = [];
    foreach ($q->fetchAll() as $m) $M[(int) $m['faza_nr']] ??= (string) $m['nazwa'];
    $mz = fn(int $n) => $M[$n] ?? $M[1] ?? $M[3] ?? 'dolne poziomy';
    $q = $db->prepare('SELECT s.relacja_id, r.rola_a, r.rola_b, r.nazwa FROM sledztwa s JOIN sledztwo_relacje r ON r.id = s.relacja_id WHERE s.id=?');
    $q->execute([$sid]);
    $rel = $q->fetch() ?: ['rola_b' => 'bliska osoba', 'nazwa' => ''];
    $pule = sl_pule($db);
    [, , $fakty] = sl_fakty_o_osobie($db, ['id' => $sid], $pule);

    $relacje = []; $wiedza = []; $kogo = [];                 // kogo: rodzaj szablonu => osoba
    $miejsca = fn(string $t) => strtr($t, ['{M1}' => $mz(1), '{M3}' => $mz(3), '{M7}' => $mz(7)]);
    $zdanie = function (array $kto, int $chec, string $temat, string $ty, array $wersje, ?array $x = null) use (&$wiedza, $a, $miejsca) {
        $f = fn($t) => $miejsca(sl_krag_formy($t, $a, (string) $kto['plec'], $x));
        $wiedza[] = [(int) $kto['id'], (int) $a['id'], $temat, $chec, $f($ty), array_map($f, $wersje)];
    };
    $szablony = SLEDZTWO_KRAG_RELACJE;
    shuffle($szablony);
    foreach ($krag as $i => $p) {
        if ($i === 0) { $relacje[] = [(int) $p['id'], null, 'poszukiwan' . ($p['plec'] === 'k' ? 'a' : 'y'), 1]; continue; }
        $kod = (string) ($p['kod'] ?? '');
        if ($kod === 'B') $relacje[] = [(int) $p['id'], (int) $a['id'], (string) $rel['rola_b'], 1];
        elseif (isset(['Z' => 1, 'S' => 1, 'W' => 1, 'V' => 1][$kod])) $relacje[] = [(int) $p['id'], (int) $a['id'], ['Z' => 'zleceniodawca', 'S' => 'śledzi ' . ($a['plec'] === 'k' ? 'ją' : 'go'), 'W' => 'świadek', 'V' => 'zgłaszający'][$kod], $kod === 'S' ? 0 : 1];
        // Każdy z kręgu ma też relację z szablonu: szef, kolega, sąsiad… (osoby z kodem dostają ją jako drugą twarz).
        $s = $szablony[($i - 1) % count($szablony)];
        $rodzaj = sl_krag_rodzaj($s[0], (string) $p['plec'], $a);
        if ($kod !== '') continue;                    // osoby z rolą w sprawie (B, Z, S, W, V) mają wiedzę z faktów o A
        $relacje[] = [(int) $p['id'], (int) $a['id'], $rodzaj, $s[1]];
        $kogo[$s[0]] ??= $p;
        foreach ($s[2] as [$chec, $temat, $ty, $wersje]) $zdanie($p, $chec, $temat, $ty, $wersje);
    }
    // Fakty o A rozdane kręgowi: wygląd i okolica wiedzą wszyscy (chętnie), gdzie, z kim, nawyk bliscy (średnio),
    // kłopoty i kryjówka po jednej osobie (niechętnie).
    foreach (array_slice($krag, 1) as $j => $p) {
        foreach ($fakty[1] as $f) if (($j + crc32($f['ja'])) % 3 === 0) $zdanie($p, 1, $f['temat'], $f['ty'], [$f['ja'], 'Tyle wiem: ' . lcfirst($f['ja'])]);
        if ($j < 6) foreach ($fakty[2] as $n => $f) if (($j + $n) % 2 === 0) $zdanie($p, 2, $f['temat'], $f['ty'], [$f['ja'], 'Hm. ' . $f['ja']]);
    }
    foreach ($fakty[3] as $n => $f) {
        $p = $krag[1 + ($n * 5) % max(1, count($krag) - 1)] ?? null;
        if ($p) $zdanie($p, 3, $f['temat'], $f['ty'], [$f['ja'], 'Dobra, powiem: ' . lcfirst($f['ja'])]);
    }
    foreach (SLEDZTWO_KRAG_PLOTKI as [$kto, $oKim, $chec, $ty, $wersje]) {
        if (isset($kogo[$kto], $kogo[$oKim])) $zdanie($kogo[$kto], $chec, 'kto', $ty, $wersje, $kogo[$oKim]);
    }
    // A wie o sobie: swoje relacje (chętnie, ogólnie); resztę o sobie mówi z metryki i historii.
    $sw = [];
    foreach ($relacje as [$o, $b, $r]) if ($b !== null) foreach ($krag as $p) if ((int) $p['id'] === $o) $sw[] = trim($p['imie'] . ' ' . ($p['nazwisko'] ?? '')) . " ({$r})";
    if ($sw) $wiedza[] = [(int) $a['id'], null, 'kto', 1, 'Znasz te osoby: ' . implode(', ', array_slice($sw, 0, 6)) . '.', ['Znam ' . implode(', ', array_slice($sw, 0, 3)) . '. I co z tego?']];
    // Jawne relacje zna każdy z kręgu, kto ma z A relację: to nimi gracz przechodzi od osoby do osoby.
    $jawne = [];
    foreach ($relacje as [$o, $b, $r, $j]) if ($j && $b !== null) foreach ($krag as $p) if ((int) $p['id'] === $o) $jawne[$o] = trim($p['imie'] . ' ' . ($p['nazwisko'] ?? '')) . " — {$r}";
    foreach (array_slice($krag, 1) as $j => $p) {
        $inni = array_values(array_filter($jawne, fn($v, $k) => $k !== (int) $p['id'], ARRAY_FILTER_USE_BOTH));
        if (!$inni) continue;
        $znam = array_slice($inni, $j % count($inni), 4);
        $wiedza[] = [(int) $p['id'], (int) $a['id'], 'kto', 1, 'Wiesz, kto jeszcze zna ' . trim($a['imie'] . ' ' . ($a['nazwisko'] ?? '')) . ': ' . implode('; ', $znam) . '.',
            [sl_krag_odeslij($znam)]];
    }

    $wlasna = !$db->inTransaction();
    if ($wlasna) $db->beginTransaction();
    try {
        $q = $db->prepare("INSERT INTO npc_relacje (gra, zakres_id, osoba_a, osoba_b, rodzaj, jawna) VALUES ('sledztwa', ?, ?, ?, ?, ?)");
        foreach ($relacje as [$o, $b, $r, $j]) $q->execute([$sid, $o, $b, mb_substr($r, 0, 60), $j]);
        $q = $db->prepare("INSERT INTO npc_wiedza (gra, zakres_id, kto, o_kim, temat, chec, tresc, wersje) VALUES ('sledztwa', ?, ?, ?, ?, ?, ?, ?)");
        foreach ($wiedza as [$kto, $oKim, $temat, $chec, $ty, $wersje]) $q->execute([$sid, $kto, $oKim, $temat, $chec, mb_substr($ty, 0, 500), json_encode(array_values($wersje), JSON_UNESCAPED_UNICODE)]);
        if ($wlasna) $db->commit();
    } catch (Throwable $e) { if ($wlasna && $db->inTransaction()) $db->rollBack(); throw $e; }
    return true;
}

// Wiedza osoby z kręgu jako fakty rozmowy: ty (prompt), ja (jedna z wersji), temat, tajne (chęć 3), chec.
function sl_krag_fakty(PDO $db, int $sid, int $postacId, string $plec): array
{
    if ($postacId <= 0 || !sl_krag_sprawy($db, $sid)) return [];
    $q = $db->prepare("SELECT id, temat, chec, tresc, wersje FROM npc_wiedza WHERE gra='sledztwa' AND zakres_id=? AND kto=? ORDER BY chec, id");
    $q->execute([$sid, $postacId]);
    $o = [];
    $dopisek = [1 => ' [MÓWISZ CHĘTNIE]', 2 => ' [powiesz, gdy droid zapyta o to wprost, a nie jesteś wrogo nastawion{y|a}]', 3 => ''];
    foreach ($q->fetchAll() as $w) {
        $wersje = json_decode((string) $w['wersje'], true) ?: [(string) $w['tresc']];
        $ja = sl_rodzaj((string) $wersje[$postacId % count($wersje)], $plec);
        $ty = (string) $w['tresc'];
        if ((int) $w['chec'] === 3 && !str_contains($ty, 'UKRYWASZ')) $ty .= ' [UKRYWASZ to — powiesz tylko złamany: udanym testem, groźbą, blefem albo dobrą wymianą]';
        $o[] = ['id' => (int) $w['id'], 'temat' => (string) $w['temat'], 'chec' => (int) $w['chec'], 'tajne' => (int) $w['chec'] === 3,
            'ty' => sl_rodzaj($ty . $dopisek[(int) $w['chec']], $plec), 'ja' => $ja, 'znaczniki' => sl_znaczniki($ja, (string) $w['temat'], [])];
    }
    return $o;
}

// ---------- Pamięć rozmów (npc_pamiec) ----------
// Po każdej rozmowie z osobą z bazy sprawy NPC zapamiętuje gracza: streszczenie całej znajomości (model AI, bez AI
// serwer), zdania wiedzy, które już padły, i zaufanie 0–5. Następna rozmowa dostaje to w prompcie zamiast całego dialogu.

function sl_krag_pamiec(PDO $db, int $sid, int $postacId, string $login): ?array
{
    if ($postacId <= 0 || !sl_krag_dostepny($db)) return null;
    $q = $db->prepare("SELECT * FROM npc_pamiec WHERE gra='sledztwa' AND zakres_id=? AND osoba=? AND login=?");
    $q->execute([$sid, $postacId, $login]);
    return $q->fetch() ?: null;
}

// Tekst do promptu NPC („JAK SIĘ ZACHOWUJESZ”): co pamięta z poprzednich rozmów i jak bardzo ufa.
function sl_krag_pamiec_tekst(PDO $db, array $r): string
{
    $sid = (int) $r['sledztwo_id'];
    $q = $db->prepare('SELECT konto_login FROM sledztwa WHERE id = ?');
    $q->execute([$sid]);
    $login = (string) $q->fetchColumn();
    $pid = (int) ($r['postac_id'] ?? 0);
    $p = sl_krag_pamiec($db, $sid, $pid, $login);
    if (!$p) return '';
    // Pamięć z kolejnych rozmów, każda rozmyta wg tego, jak dawno była (npc_rozmowy_zapis, api/npc_rozmycie.php).
    $q = $db->prepare("SELECT kiedy_gry, pamiec, rozmycie FROM npc_rozmowy_zapis WHERE gra='sledztwa' AND zakres_id=? AND osoba=? AND login=?
        ORDER BY kiedy_gry DESC LIMIT 8");
    $q->execute([$sid, $pid, $login]);
    $l = [];
    foreach (array_reverse($q->fetchAll()) as $w) {
        $kiedy = (int) $w['rozmycie'] >= 3 ? 'dawno temu' : sl_data_gry((int) $w['kiedy_gry'], (int) $w['rozmycie'] === 0);
        $l[] = "  · {$kiedy}: " . trim((string) $w['pamiec']);
    }
    if (!$l) return '';
    $z = (int) $p['zaufanie'];
    return "- PAMIĘĆ ROZMÓW z tym droidem (im dawniej, tym mniej pamiętasz):\n" . implode("\n", $l)
        . "\n  Zaufanie do niego: " . ['żadne', 'małe', 'umiarkowane', 'spore', 'duże', 'pełne'][min(5, $z)] . " ({$z}/5)."
        . ' Nawiąż do tego, nie udawaj, że się nie znacie. To, co już mu zdradzono, nie jest dla ciebie tajemnicą.';
}

// Stały zapis rozmowy (każdej, także z przechodniem): gracz, NPC, czas gry, pełny dialog. Nigdy nie znika;
// pamięć NPC (kolumna pamiec) rozmywa z czasem api/npc_rozmycie.php.
function sl_npc_zapisz_rozmowe(PDO $db, array $r): void
{
    if (!sl_krag_dostepny($db)) return;
    $q = $db->prepare("SELECT kto, tresc FROM sledztwo_rozmowy_wpisy WHERE rozmowa_id = ? ORDER BY id");
    $q->execute([(int) $r['id']]);
    $wpisy = array_values(array_filter($q->fetchAll(), fn($w) => in_array($w['kto'], ['droid', 'npc', 'system'], true)));
    if (!array_filter($wpisy, fn($w) => $w['kto'] !== 'system')) return;
    $q = $db->prepare("SELECT s.konto_login, p.imie, p.nazwisko FROM sledztwa s LEFT JOIN sledztwo_postacie p ON p.id = ? WHERE s.id = ?");
    $q->execute([(int) ($r['postac_id'] ?? 0), (int) $r['sledztwo_id']]);
    $o = $q->fetch();
    if (!$o) return;
    $kto = $o['imie'] !== null ? trim($o['imie'] . ' ' . ($o['nazwisko'] ?? '')) : (function_exists('sl_opis_rozmowcy') ? sl_opis_rozmowcy($r) : 'rozmówca');
    $zapis = implode("\n", array_map(fn($w) => ['droid' => 'Droid', 'npc' => $kto, 'system' => '[gra]'][$w['kto']] . ': ' . $w['tresc'], $wpisy));
    // Tego samego dnia NPC pamięta dialog prawie dosłownie (bez wpisów gry, najwyżej ostatnie ~1500 znaków).
    $pamiec = implode("\n", array_map(fn($w) => ($w['kto'] === 'droid' ? 'Droid' : 'Ty') . ': ' . $w['tresc'], array_filter($wpisy, fn($w) => $w['kto'] !== 'system')));
    if (mb_strlen($pamiec) > 1500) $pamiec = '…' . mb_substr($pamiec, -1500);
    $db->prepare("INSERT INTO npc_rozmowy_zapis (gra, zakres_id, osoba, osoba_opis, login, kiedy_gry, kiedy_utc, zapis, pamiec)
        VALUES ('sledztwa', ?, ?, ?, ?, ?, UTC_TIMESTAMP(), ?, ?)")
        ->execute([(int) $r['sledztwo_id'], (int) ($r['postac_id'] ?? 0), mb_substr($kto . ' · kontakt ' . ($r['kontakt'] ?? ''), 0, 200),
            (string) $o['konto_login'], sl_teraz(), $zapis, $pamiec]);
}

// Wywoływane przy końcu rozmowy (sl_rozmowa_zakoncz): zaufanie i zdania, które padły.
function sl_krag_zapamietaj(PDO $db, array $r): void
{
    $sid = (int) $r['sledztwo_id'];
    $pid = (int) ($r['postac_id'] ?? 0);
    if ($pid <= 0 || !sl_krag_dostepny($db)) return;
    $q = $db->prepare('SELECT s.konto_login, p.imie, p.nazwisko, p.plec FROM sledztwa s JOIN sledztwo_postacie p ON p.id = ? WHERE s.id = ?');
    $q->execute([$pid, $sid]);
    $o = $q->fetch();
    if (!$o) return;
    $login = (string) $o['konto_login'];
    $q = $db->prepare("SELECT kto, tresc FROM sledztwo_rozmowy_wpisy WHERE rozmowa_id = ? ORDER BY id");
    $q->execute([(int) $r['id']]);
    $wpisy = $q->fetchAll();
    $npc = implode("\n", array_map(fn($w) => (string) $w['tresc'], array_filter($wpisy, fn($w) => $w['kto'] === 'npc')));
    if (!array_filter($wpisy, fn($w) => $w['kto'] === 'droid' || $w['kto'] === 'npc')) return;
    $stara = sl_krag_pamiec($db, $sid, $pid, $login);

    // Zdania wiedzy, które padły (dowolna wersja w wypowiedziach NPC).
    $padlo = $stara ? (json_decode((string) $stara['padlo'], true) ?: []) : [];
    $q = $db->prepare("SELECT id, wersje FROM npc_wiedza WHERE gra='sledztwa' AND zakres_id=? AND kto=?");
    $q->execute([$sid, $pid]);
    $plec = $o['plec'] === 'k' ? 'k' : 'm';
    $nowe = [];
    foreach ($q->fetchAll() as $w) foreach (json_decode((string) $w['wersje'], true) ?: [] as $v) {
        if ($npc !== '' && str_contains($npc, sl_rodzaj((string) $v, $plec)) && !in_array((int) $w['id'], $padlo, true)) { $padlo[] = (int) $w['id']; $nowe[] = sl_rodzaj((string) $v, $plec); break; }
    }
    $nastroj = (string) ($r['nastroj'] ?? 'obojetny');
    $q = $db->prepare('SELECT nastroj FROM sledztwo_rozmowy WHERE id = ?');
    $q->execute([(int) $r['id']]);
    $nastroj = (string) ($q->fetchColumn() ?: $nastroj);
    $zaufanie = max(0, min(5, (int) ($stara['zaufanie'] ?? 1) + (['uprzejmy' => 1, 'wrogi' => -2, 'przestraszony' => -1][$nastroj] ?? 0)));
    $testy = array_values(array_map(fn($w) => preg_replace('/^Test: ([^—]+) — (\S+).*$/u', '$1: $2', (string) $w['tresc']),
        array_filter($wpisy, fn($w) => $w['kto'] === 'system' && str_starts_with((string) $w['tresc'], 'Test:'))));

    // Streszczenie serwera (zawsze), potem próba modelem.
    $kiedy = function_exists('sl_data_gry') ? sl_data_gry(sl_teraz()) : '';
    $streszczenie = trim(($stara['streszczenie'] ?? '') . ' ' . ($kiedy ? "Rozmowa {$kiedy}: " : 'Kolejna rozmowa: ')
        . ($nowe ? 'powiedział' . ($plec === 'k' ? 'aś' : 'eś') . ' droidowi: „' . implode('”, „', array_map(fn($x) => mb_substr($x, 0, 120), $nowe)) . '”. ' : 'nic ważnego mu nie zdradził' . ($plec === 'k' ? 'aś' : 'eś') . '. ')
        . ($testy ? 'Droid próbował: ' . implode('; ', $testy) . '. ' : '')
        . 'Rozstaliście się w nastroju: ' . $nastroj . '.');
    // Długa pamięć bez AI: tylko ostatnie ~1500 znaków, żeby prompt nie rósł bez końca.
    if (mb_strlen($streszczenie) > 1500) $streszczenie = '…' . mb_substr($streszczenie, -1500);
    $db->prepare("INSERT INTO npc_pamiec (gra, zakres_id, osoba, login, zaufanie, streszczenie, padlo, zmieniono_utc)
        VALUES ('sledztwa', ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())
        ON DUPLICATE KEY UPDATE zaufanie = VALUES(zaufanie), streszczenie = VALUES(streszczenie), padlo = VALUES(padlo), zmieniono_utc = VALUES(zmieniono_utc)")
        ->execute([$sid, $pid, $login, $zaufanie, $streszczenie, json_encode(array_values($padlo))]);
}

// Odesłanie do innych z kręgu po ludzku, nie listą: „Spytaj X, to jego szef. Albo Y — sąsiadka.”
function sl_krag_odeslij(array $znam): string
{
    $o = array_map(fn($z) => array_map('trim', explode(' — ', (string) $z, 2)) + [1 => ''], array_slice($znam, 0, 2));
    $t = 'Spytaj ' . $o[0][0] . ($o[0][1] !== '' ? ", to {$o[0][1]}." : '.');
    if (isset($o[1])) $t .= ' Albo ' . $o[1][0] . ($o[1][1] !== '' ? " — {$o[1][1]}." : '.');
    return $t;
}

// ---------- Figuranci: kto jest kim wobec poszukiwanego (oznaczenia kolorami w tablecie) ----------
// kat: sprawa (czerwony: poszukiwany albo denat), przychylny (zielony), niezalezny (żółty), wrogi (czarny).
// znany: gracz zna imię (padło w notatniku albo w rozmowie; poszukiwany i zgłaszający od początku).
// opis: jak droid opisuje osobę, której imienia nie zna (płeć, gatunek, wiek na oko, na kogo wygląda).
function sl_figuranci(PDO $db, array $s): array
{
    static $pam = [];
    $sid = (int) $s['id'];
    if (isset($pam[$sid])) return $pam[$sid];
    $pule = sl_pule($db);
    [, $status] = sl_fakty_o_osobie($db, $s, $pule);
    $denat = (bool) preg_match('/zamordow|zabit|martw|zmarł|ciał|zgin/u', (string) $status);
    $rel = [];
    if (sl_krag_dostepny($db)) {
        $q = $db->prepare("SELECT osoba_a, rodzaj FROM npc_relacje WHERE gra='sledztwa' AND zakres_id=? AND osoba_b IS NOT NULL ORDER BY id");
        $q->execute([$sid]);
        foreach ($q->fetchAll() as $r) $rel[(int) $r['osoba_a']] ??= (string) $r['rodzaj'];
    }
    // Imię padło w notatniku albo w rozmowie (LIKE po imieniu, bez wczytywania tekstów do PHP).
    $q = $db->prepare("SELECT p.id, p.kod, p.imie, p.nazwisko, p.przydomek, p.plec, p.wiek, p.gatunek_kod, p.archetyp_kod,
            (EXISTS (SELECT 1 FROM sledztwo_tropy t WHERE t.sledztwo_id = p.sledztwo_id AND t.tresc LIKE CONCAT('%', p.imie, '%'))
             OR EXISTS (SELECT 1 FROM sledztwo_rozmowy_wpisy w JOIN sledztwo_rozmowy r ON r.id = w.rozmowa_id
                WHERE r.sledztwo_id = p.sledztwo_id AND w.tresc LIKE CONCAT('%', p.imie, '%'))) AS padlo
        FROM sledztwo_postacie p WHERE p.sledztwo_id = ? ORDER BY p.id");
    $q->execute([$sid]);
    $rows = $q->fetchAll();
    // Gdzie droid spotkał osobę ostatnio (rozmowa): tam jej szukać.
    $gdzie = [];
    $q = $db->prepare("SELECT postac_id, lokalizacja_id, poziom, pokoj, rozpoczeto_utc FROM sledztwo_rozmowy WHERE sledztwo_id = ? AND postac_id IS NOT NULL ORDER BY id");
    $q->execute([$sid]);
    $bud = sl_budynki($db, $s);
    foreach ($q->fetchAll() as $r) $gdzie[(int) $r['postac_id']] = ($r['lokalizacja_id'] !== null ? ($bud[(int) $r['lokalizacja_id']]['nazwa'] ?? 'budynek') : 'kompleks')
        . ", poziom {$r['poziom']}" . ($r['pokoj'] !== 'korytarz' ? ", lokal {$r['pokoj']}" : ', korytarz') . ' (' . sl_data_gry((int) (sl_z_utc((string) $r['rozpoczeto_utc']) ?? 0)) . ')';
    $o = [];
    foreach ($rows as $p) {
        $id = (int) $p['id'];
        $kod = (string) ($p['kod'] ?? '');
        $rodzaj = $rel[$id] ?? '';
        $k = $p['plec'] === 'k';
        [$kat, $rola] = match (true) {
            $kod === 'A' => ['sprawa', $denat ? 'denat' : ($k ? 'poszukiwana' : 'poszukiwany')],
            $kod === 'S' => ['wrogi', 'śledzi poszukiwanego'],
            $kod === 'Z' => ['wrogi', 'zleceniodawca'],
            $kod === 'V' => ['przychylny', $k ? 'zgłaszająca' : 'zgłaszający'],
            $kod === 'W' => ['niezalezny', 'świadek'],
            $kod === 'B' => ['przychylny', $rodzaj !== '' ? $rodzaj : 'bliska osoba'],
            (bool) preg_match('/wierzyciel|wspólni|śledzi|wróg|rywal/u', $rodzaj) => ['wrogi', $rodzaj],
            (bool) preg_match('/koleg|sąsiad|kumpel|barman|partner|przyjaci|bliska|brat|siostr|rodzin/u', $rodzaj) => ['przychylny', $rodzaj],
            default => ['niezalezny', $rodzaj !== '' ? $rodzaj : 'osoba z otoczenia'],
        };
        $gat = $pule['gatunki'][$p['gatunek_kod']]['nazwa'] ?? $p['gatunek_kod'];
        $arch = $pule['archetypy'][$p['archetyp_kod']]['nazwa'] ?? '';
        $w = $p['wiek'] !== null ? (int) $p['wiek'] : null;
        $kto = $p['gatunek_kod'] === 'droid' ? 'droid' : ($w !== null && $w < 25 ? ($k ? 'młoda kobieta' : 'młody mężczyzna')
            : ($w !== null && $w >= 55 ? ($k ? 'starsza kobieta' : 'starszy mężczyzna') : ($k ? 'kobieta' : ($p['plec'] === 'n' ? 'osoba' : 'mężczyzna'))));
        $o[] = ['id' => $id, 'imie' => trim($p['imie'] . ' ' . ($p['nazwisko'] ?? '')), 'krotko' => (string) $p['imie'], 'kat' => $kat, 'rola' => $rola,
            'znany' => in_array($kod, ['A', 'V'], true) || (int) $p['padlo'] === 1,
            'gdzie' => $gdzie[$id] ?? null,
            'opis' => $kto . ($p['gatunek_kod'] !== 'czlowiek' && $p['gatunek_kod'] !== 'droid' ? " ({$gat})" : '') . ($arch !== '' ? ", na oko " . mb_strtolower($arch) : '')];
    }
    $kol = ['sprawa' => 0, 'przychylny' => 1, 'niezalezny' => 2, 'wrogi' => 3];
    usort($o, fn($x, $y) => [$kol[$x['kat']], $x['imie']] <=> [$kol[$y['kat']], $y['imie']]);
    return $pam[$sid] = $o;
}
