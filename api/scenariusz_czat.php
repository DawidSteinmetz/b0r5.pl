<?php
// Rozmowa postaci AI w misji solo. Każda postać ma własny prompt: widzi swoją kartę, swoją pamięć i to, co sama słyszała. Cudzych
// sekretów nie zna, bo ich nie dostaje. Kto mówi następny i po co, wybiera zwykły kod niżej, a model tylko pisze kwestię.
//
// Jedno wywołanie to jedna kwestia. Przebieg rozmowy trzyma serwer (czat_sesje), więc przeglądarka nie może dopisać postaci cudzych słów.
// Karta postaci (scenariusze.dane.osoby[].karta): kim, historia, charakter, mowa, cel, sekret, zdradzi, wiedza, inni{kod: tekst}, iskry[].

declare(strict_types=1);

const CZAT_PAMIEC_WPISOW = 18;      // tyle ostatnich kwestii widzi model
const CZAT_LIMIT_SESJI = 240;       // kwestii AI w jednej grze
const CZAT_LIMIT_DNIA = 300;        // kwestii AI na konto i dobę; limit całej gry jest w konfiguracja-ai.php
const CZAT_PO_CO_GRACZ = 8;         // po tylu kwestiach bez gracza temat się domyka

// Tekst z przeglądarki albo od modelu: jedna linia, bez nawiasów pól szablonu.
function czat_tekst(mixed $t, int $maks): string
{
    $t = is_string($t) ? $t : '';
    return mb_substr(trim((string) preg_replace('/\s+/u', ' ', strtr($t, ['{' => '(', '}' => ')']))), 0, $maks);
}

function czat_wolany(string $tekst, array $o): bool
{
    $rdzen = (string) ($o['rdzen'] ?? explode(' ', (string) $o['imie'])[0]);
    return (bool) preg_match('/(?<!\pL)' . preg_quote($rdzen, '/') . '/iu', $tekst);
}

// Kto mówi następny: wywołany po imieniu, zagadnięty, potem ten, kto najdłużej milczy. Odrobina losu, żeby nie szło w kółko.
function czat_kto(array $osoby, array $wpisy): string
{
    $ost = $wpisy ? $wpisy[count($wpisy) - 1] : null;
    $poprzedni = '';      // ostatnia postać przed wtrąceniem gracza
    foreach (array_reverse($wpisy) as $w) if ($w['k'] !== 'gracz' && $w['k'] !== 'cisza') { $poprzedni = $w['k']; break; }
    $naj = '';
    $ocena = -INF;
    foreach ($osoby as $k => $o) {
        $cisza = 0;
        foreach (array_reverse($wpisy) as $w) { if ($w['k'] === $k) break; $cisza++; }
        $p = mt_rand(0, 100) / 100 + min($cisza, 6) * 0.5;
        if ($ost && $ost['k'] === 'gracz') {
            if (czat_wolany($ost['t'], $o)) $p += 10;
            if ($k === $poprzedni) $p += 2.5;
        } elseif ($ost) {
            if ($ost['k'] === $k && count($osoby) > 1) $p -= 100;
            if (($ost['do'] ?? '') === $k) $p += 4;
            elseif (czat_wolany($ost['t'], $o)) $p += 2;
        }
        if ($p > $ocena) { $ocena = $p; $naj = (string) $k; }
    }
    return $naj;
}

// Polecenie na tę jedną kwestię.
function czat_zadanie(array $o, array $osoby, array &$stan, string $gracz): string
{
    $kod = $o['kod'];
    $wpisy = $stan['wpisy'];
    $ost = $wpisy ? $wpisy[count($wpisy) - 1] : null;
    $bezGracza = 0;
    foreach (array_reverse($wpisy) as $w) { if ($w['k'] === 'gracz' || $w['k'] === 'cisza') break; $bezGracza++; }
    if ($ost && $ost['k'] === 'gracz') {
        $zad = czat_wolany($ost['t'], $o) || count($osoby) === 1 ? "{$gracz} mówi wprost do ciebie. Odpowiedz na to, co padło."
            : "{$gracz} wtrąca się do rozmowy. Zareaguj na te słowa po swojemu. Jeśli to pytanie, odpowiedz albo otwarcie odmów odpowiedzi.";
    } elseif (!$ost || $ost['k'] === 'cisza') {
        $wolne = array_values(array_diff(array_keys($o['karta']['iskry'] ?? []), $stan['iskry'][$kod] ?? []));
        if ($wolne) {
            $i = $wolne[array_rand($wolne)];
            $stan['iskry'][$kod][] = $i;
            $zad = 'Przerywasz ciszę i zaczynasz nowy temat. Powód: ' . $o['karta']['iskry'][$i];
        } else $zad = 'Przerywasz ciszę. Wróć do czegoś, co padło wcześniej i nie daje ci spokoju, albo zrób krok w stronę swojego celu.';
    } elseif ($bezGracza >= CZAT_PO_CO_GRACZ) {
        $zad = 'Temat się wyczerpał. Domknij go jednym zdaniem po swojemu i nie zadawaj pytania. Ustaw koniec_tematu na true.';
    } elseif (($ost['do'] ?? '') === $kod) {
        $zad = ($osoby[$ost['k']]['imie'] ?? 'Ktoś') . ' mówi do ciebie. Odpowiedz na to, co padło.';
    } elseif ($bezGracza >= 4 && mt_rand(1, 100) <= 30) {
        $zad = "Zwróć się do osoby, która słucha ({$gracz}): zapytaj o zdanie, o coś, co widziała, albo poproś o rozsądzenie sporu.";
    } else {
        $zad = ['Dorzuć coś od siebie: przypomnij sobie podobną historię albo podaj szczegół, o którym inni nie wiedzą.', 'Nie zgódź się z czymś, co padło, i powiedz dlaczego.',
            'Zapytaj o to, co cię w tym zaciekawiło.', 'Skieruj rozmowę w stronę swojego celu, ale nie mów o nim wprost.', 'Skomentuj to krótko, po swojemu.'][mt_rand(0, 4)];
    }
    $r = mt_rand(1, 100);
    return $zad . ' Długość: ' . ($r <= 40 ? 'jedno krótkie zdanie.' : ($r <= 85 ? 'najwyżej dwa zdania.' : 'trzy albo cztery zdania, jeśli masz co opowiedzieć.'));
}

function czat_stosunek(int $n): string
{
    return $n <= -3 ? 'wrogość' : ($n < 0 ? 'niechęć' : ($n === 0 ? 'nic szczególnego' : ($n < 3 ? 'sympatia' : 'zaufanie')));
}

function czat_kwestia(array $o, array $osoby, array &$stan, array $d, array $gracz, float $godz): array
{
    $kod = $o['kod'];
    $karta = $o['karta'];
    $imieG = $gracz['imie'];
    $zapis = [];
    foreach (array_slice($stan['wpisy'], -CZAT_PAMIEC_WPISOW) as $w) {
        if ($w['k'] === 'cisza') { $zapis[] = '(dłuższa cisza)'; continue; }
        if (!in_array($kod, $w['s'] ?? [$kod], true)) continue;      // nie słyszał, bo go przy tym nie było
        $zapis[] = ($w['k'] === 'gracz' ? $imieG : ($w['k'] === $kod ? 'TY' : $osoby[$w['k']]['imie'] ?? 'ktoś')) . ': ' . $w['t'];
    }
    $inni = [];
    foreach ($osoby as $k => $q) if ($k !== $kod) $inni[] = "- {$q['imie']}" . ($q['kim'] ?? '' ? " ({$q['kim']})" : '') . ': ' . ($karta['inni'][$k] ?? 'znasz z widzenia') . ' Teraz: ' . czat_stosunek((int) ($stan['stos'][$kod][$k] ?? 0)) . '.';
    $n = (int) ($stan['stos'][$kod]['gracz'] ?? 0);
    $plec = $gracz['plec'] === 'k' ? 'kobieta' : 'mężczyzna';
    $inni[] = "- {$imieG} ({$plec}, rozmówca z zewnątrz): " . ($d['czat']['gracz'] ?? 'obca osoba') . ' Teraz: ' . czat_stosunek($n) . '.';
    $pora = $godz < 5 || $godz >= 22 ? 'noc' : ($godz < 8 ? 'świt' : ($godz < 17 ? 'dzień' : 'zmierzch'));
    $zadanie = czat_zadanie($o, $osoby, $stan, $imieG);
    $w = ai_wywolaj('scenariusz_kwestia', [
        'npc' => ['imie' => $o['imie'], 'kim' => $karta['kim'], 'historia' => $karta['historia'], 'charakter' => $karta['charakter'], 'mowa' => $karta['mowa'], 'cel' => $karta['cel'],
            'sekret' => $karta['sekret'] ?? 'Nie masz sekretów.', 'zdradzi' => $karta['zdradzi'] ?? 'Nigdy.', 'wiedza' => $karta['wiedza'] ?? 'Nic szczególnego.',
            'inni' => implode("\n", $inni), 'pamiec' => implode("\n", array_map(fn($p) => '- ' . $p, $stan['pam'][$kod] ?? [])) ?: 'Na razie nic ważnego.'],
        'swiat' => ['opis' => $d['czat']['swiat'], 'pora' => $pora],
        'rozmowa' => ['zapis' => $zapis ? implode("\n", $zapis) : '(nikt się jeszcze nie odezwał)', 'zadanie' => $zadanie],
        'imiona' => implode(', ', array_merge(array_map(fn($q) => $q['imie'], array_values(array_filter($osoby, fn($q) => $q['kod'] !== $kod))), [$imieG, 'wszyscy'])),
    ]);
    $t = czat_tekst($w['wypowiedz'], 600);
    $t = trim((string) preg_replace(['/\*[^*]*\*/u', '/^(TY|' . preg_quote($o['imie'], '/') . ')\s*:\s*/iu', '/^[\s"„”]+|[\s"„”]+$/u'], '', $t));
    if ($t === '') throw new AiBlad('Pusta kwestia.');
    $do = '';
    if (czat_wolany((string) $w['do'], ['rdzen' => explode(' ', $imieG)[0], 'imie' => $imieG])) $do = 'gracz';
    else foreach ($osoby as $k => $q) if ($k !== $kod && czat_wolany((string) $w['do'], $q)) $do = (string) $k;
    $zmiana = ['lepiej' => 1, 'gorzej' => -1][mb_strtolower(trim((string) $w['stosunek']))] ?? 0;
    // Stosunek zmienia ten, kto przed chwilą mówił do tej postaci, a nie ten, do kogo ona się zwraca.
    $ost = $stan['wpisy'] ? $stan['wpisy'][count($stan['wpisy']) - 1]['k'] : '';
    if ($zmiana && $ost !== '' && $ost !== 'cisza' && $ost !== $kod) $stan['stos'][$kod][$ost] = max(-5, min(5, (int) ($stan['stos'][$kod][$ost] ?? 0) + $zmiana));
    $pam = czat_tekst($w['zapamietaj'], 160);
    if (mb_strlen($pam) > 4) $stan['pam'][$kod] = array_slice([...($stan['pam'][$kod] ?? []), $pam], -12);
    return ['k' => $kod, 't' => $t, 'do' => $do, 'koniec' => (bool) $w['koniec_tematu']];
}

function scenariusz_mow(array $u, array $d, array $w): never
{
    if (empty($d['czat'])) blad('Ta misja nie ma rozmów AI.');
    if (session_status() === PHP_SESSION_ACTIVE) session_write_close();      // model myśli kilka sekund, inne zapytania konta nie mogą czekać
    $db = polaczenie_bazy();
    $gid = (string) $u['id'];
    $kod = (string) $d['kod'];
    $wszyscy = [];
    foreach ($d['osoby'] as $o) if (!empty($o['karta'])) $wszyscy[$o['kod']] = $o;
    $obecni = array_values(array_intersect(array_keys($wszyscy), array_map(fn($x) => is_string($x) ? $x : '', (array) ($w['obecni'] ?? []))));
    if (!$obecni) blad('Nikogo nie ma w pobliżu.');
    $osoby = array_intersect_key($wszyscy, array_flip($obecni));
    $tekst = czat_tekst($w['tekst'] ?? '', 400);
    $gracz = ['imie' => czat_tekst($w['imie'] ?? '', 40) ?: 'Nieznajomy', 'plec' => ($w['plec'] ?? '') === 'k' ? 'k' : 'm'];

    $sid = (int) ($w['sesja'] ?? 0);
    $q = $db->prepare('SELECT id, stan, kwestie FROM czat_sesje WHERE id = ? AND gracz_id = ? AND scenariusz = ?');
    $q->execute([$sid, $gid, $kod]);
    $s = $q->fetch(PDO::FETCH_ASSOC);
    if (!$s) {
        $db->prepare("INSERT INTO czat_sesje (scenariusz, gracz_id, stan) VALUES (?, ?, '{}')")->execute([$kod, $gid]);
        $s = ['id' => (int) $db->lastInsertId(), 'stan' => '{}', 'kwestie' => 0];
    }
    $sid = (int) $s['id'];
    $zamek = $db->prepare('SELECT GET_LOCK(?, 0)');
    $zamek->execute(["czat_{$sid}"]);
    if ((int) $zamek->fetchColumn() !== 1) blad('Ktoś właśnie mówi.', 409);
    $q->execute([$sid, $gid, $kod]);      // stan pod zamkiem, nie sprzed niego
    $s = $q->fetch(PDO::FETCH_ASSOC);
    $stan = (json_decode((string) $s['stan'], true) ?: []) + ['wpisy' => [], 'pam' => [], 'stos' => [], 'iskry' => []];

    $odp = ['sesja' => $sid, 'wpis' => null];
    $ile = 0;
    if ($tekst !== '') $stan['wpisy'][] = ['k' => 'gracz', 't' => $tekst, 's' => $obecni];
    elseif (!empty($w['cisza']) && $stan['wpisy'] && $stan['wpisy'][count($stan['wpisy']) - 1]['k'] !== 'cisza') $stan['wpisy'][] = ['k' => 'cisza', 't' => ''];
    $dzis = $db->prepare('SELECT COALESCE(SUM(kwestie), 0) FROM czat_sesje WHERE gracz_id = ? AND zaczeto >= UTC_DATE()');
    $dzis->execute([$gid]);
    if ((int) $s['kwestie'] >= CZAT_LIMIT_SESJI || (int) $dzis->fetchColumn() >= CZAT_LIMIT_DNIA) {
        $odp['limit'] = true;
    } else {
        try {
            $kto = czat_kto($osoby, $stan['wpisy']);
            $k = czat_kwestia($osoby[$kto], $osoby, $stan, $d, $gracz, (float) ($w['godz'] ?? 18));
            $ile = 1;
            $stan['wpisy'][] = ['k' => $k['k'], 't' => $k['t'], 'do' => $k['do'], 's' => $obecni];
            $odp['wpis'] = $k;
        } catch (AiBlad $e) {
            $odp['awaria'] = true;
            if (($u['rola'] ?? '') === 'mg') $odp['powod'] = $e->getMessage();
        }
    }
    $stan['wpisy'] = array_slice($stan['wpisy'], -60);
    $db->prepare('UPDATE czat_sesje SET stan = ?, kwestie = kwestie + ? WHERE id = ?')->execute([json_encode($stan, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), $ile, $sid]);
    $db->prepare('SELECT RELEASE_LOCK(?)')->execute(["czat_{$sid}"]);
    odpowiedz($odp);
}
