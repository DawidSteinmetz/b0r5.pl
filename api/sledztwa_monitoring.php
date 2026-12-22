<?php
declare(strict_types=1);

// Śledztwa: co robiły osoby sprawy (npc_zdarzenia, SQL 086) i analiza monitoringu obiektu przez droida.
// Droid z urzędu ma zgodę lokalnych władz na wgląd w nagrania całego obiektu. Analiza powierzchowna trwa 1 minutę,
// średnia 3, dokładna 5; pierwszy raport po 10 s, potem kolejne fakty: im dłuższa analiza, tym trudniejsze zdarzenia
// widzi (trudnosc ≤ poziom) i tym więcej ich wyłapuje. Wyłapane trafiają do notatnika jako tropy; występek osoby
// (temat „wystepek”) to podstawa szantażu w rozmowie z nią (podejście „szantaz” w api/sledztwa.php).
// Wymaga api/sledztwa.php (sl_teraz, sl_data_gry, sl_trop_zapisz).

const SLEDZTWO_MONITORING_S = [1 => 60, 2 => 180, 3 => 300];
const SLEDZTWO_MONITORING_NAZWY = [1 => 'powierzchowna', 2 => 'średnia', 3 => 'dokładna'];
const SLEDZTWO_MONITORING_PIERWSZY_S = 10;

// Zwykłe zajęcia: [opis w 3. osobie, miejsce]. {o} = imię i nazwisko.
const SLEDZTWO_ZAJECIA = [
    ['{o} gra w sabaka przy stole na sali gier', 'kasyno'], ['{o} pije sam(a) przy barze, długo', 'bar'],
    ['{o} odbiera paczkę od kuriera w holu', 'hol'], ['{o} rozmawia przez komunikator na korytarzu, nerwowo', 'korytarz'],
    ['{o} wchodzi do windy towarowej i jedzie w dół', 'winda towarowa'], ['{o} kłóci się z kimś przy automatach', 'kasyno'],
    ['{o} płaci kredytami w kasie i wychodzi szybko', 'kasa'], ['{o} czeka przed biurem prawie godzinę', 'biuro'],
    ['{o} wynosi skrzynkę z magazynu', 'magazyn'], ['{o} rozgląda się i chowa coś do kieszeni kurtki', 'korytarz'],
    ['{o} siedzi w kantynie z dwiema osobami i przegląda datapad', 'bar'], ['{o} wchodzi do pokoju z obcym i wychodzi po kwadransie', 'pokój'],
    ['{o} wypija przy barze kilka drinków w niecałą godzinę i ledwo trafia do wyjścia', 'bar'], ['{o} schodzi ze stanowiska na kwadrans i wraca z pustymi rękami', 'hol'],
    ['{o} trzy razy wraca pod te same drzwi i za każdym razem rezygnuje', 'korytarz'], ['{o} przegrywa przy automacie spory plik kredytów i wychodzi wściekł(a)', 'kasyno'],
];
// Występki: [opis, miejsce, czym grozi (do wypowiedzi droida)].
const SLEDZTWO_WYSTEPKI = [
    ['{o} wsuwa strażnikowi plik kredytów, strażnik odwraca wzrok', 'hol', 'przekupstwo funkcjonariusza ochrony'],
    ['{o} przekłada pakunki z przyprawą do skrzyni z częściami', 'magazyn', 'przemyt przyprawy'],
    ['{o} podmienia żetony przy stole sabaka', 'kasyno', 'oszustwo w grze'],
    ['{o} wyłamuje zamek szafki serwisowej i coś z niej wynosi', 'korytarz techniczny', 'kradzież z włamaniem'],
    ['{o} podłącza slicerski moduł do terminala obiektu', 'korytarz', 'włamanie do sieci obiektu'],
    ['{o} sprzedaje blaster bez numerów seryjnych w ciemnym kącie', 'bar', 'nielegalny handel bronią'],
    ['{o} przyjmuje zakłady na walki zwierząt na zapleczu', 'zaplecze', 'nielegalny bukmacher'],
    ['{o} zastrasza handlarza i zabiera mu utarg', 'sklep', 'wymuszenie'],
    ['{o} wymienia fałszywe identyfikatory z droidem kurierem', 'winda towarowa', 'fałszowanie dokumentów'],
];

function sl_mon_dostepny(PDO $db): bool
{
    static $ok = null;
    if ($ok !== null) return $ok;
    try { $db->query('SELECT 1 FROM npc_zdarzenia LIMIT 1'); $db->query('SELECT 1 FROM sledztwo_monitoring LIMIT 1'); return $ok = true; }
    catch (PDOException $e) { return $ok = false; }
}

// Zdarzenia sprawy: każdy z kręgu 2 zwykłe (trudność 1 i 2), mniej więcej co drugi występek (trudność 2 albo 3),
// poszukiwany (A) ostatnie widzenia w miejscach sprawy, kryjówka dopiero w dokładnej analizie. Osoba zna własne
// zdarzenia (npc_wiedza: zwykłe chętnie, występek ukrywa), więc ma o czym mówić, a złamana mówi także o występku.
function sl_mon_przygotuj(PDO $db, int $sid): bool
{
    if (!sl_mon_dostepny($db)) return false;
    $q = $db->prepare("SELECT COUNT(*) FROM npc_zdarzenia WHERE gra='sledztwa' AND zakres_id=?");
    $q->execute([$sid]);
    if ((int) $q->fetchColumn() > 0) return true;
    $q = $db->prepare("SELECT * FROM sledztwo_postacie WHERE sledztwo_id=? ORDER BY FIELD(kod, 'A', 'B', 'Z', 'S', 'W', 'V') = 0, FIELD(kod, 'A', 'B', 'Z', 'S', 'W', 'V'), id");
    $q->execute([$sid]);
    $krag = array_slice($q->fetchAll(), 0, SLEDZTWO_KRAG);
    if (!$krag) return false;
    $q = $db->prepare('SELECT faza_nr, nazwa FROM sledztwo_miejsca WHERE sledztwo_id=? ORDER BY faza_nr');
    $q->execute([$sid]);
    $M = [];
    foreach ($q->fetchAll() as $m) $M[(int) $m['faza_nr']] ??= (string) $m['nazwa'];
    mt_srand(crc32("monitoring|{$sid}"), MT_RAND_MT19937);
    $teraz = sl_teraz();
    $kiedy = fn(int $odH, int $doH) => $teraz - mt_rand($odH * 3600, $doH * 3600);
    $imie = fn(array $p) => trim($p['imie'] . ' ' . ($p['nazwisko'] ?? ''));
    $rodzaj = fn(string $t, array $p) => strtr($t, ['sam(a)' => $p['plec'] === 'k' ? 'sama' : 'sam', 'wściekł(a)' => $p['plec'] === 'k' ? 'wściekła' : 'wściekły']);
    $z = []; $wiedza = [];
    $wystepki = SLEDZTWO_WYSTEPKI;
    shuffle($wystepki);
    foreach ($krag as $i => $p) {
        $o = $imie($p);
        if ($i === 0) {
            foreach ([[1, 1, 6, 30], [3, 2, 4, 20], [7, 3, 2, 12]] as [$faza, $tr, $odH, $doH]) {
                if (empty($M[$faza])) continue;
                $z[] = [(int) $p['id'], $kiedy($odH, $doH), $M[$faza], ($tr === 3 ? "{$o} wchodzi tylnym wejściem, rozgląda się i znika na długo" : "{$o} przechodzi przez obiekt, nie zatrzymuje się"), 0, $tr];
            }
            continue;
        }
        $zw = SLEDZTWO_ZAJECIA;
        shuffle($zw);
        foreach ([[$zw[0], 1], [$zw[1], 2]] as [[$opis, $gdzie], $tr]) {
            $t = $kiedy(2, 40);
            $z[] = [(int) $p['id'], $t, $gdzie, $rodzaj(strtr($opis, ['{o}' => $o]), $p), 0, $tr];
            $wiedza[] = [(int) $p['id'], 1, 'Monitoring by to pokazał: ' . sl_data_gry($t) . ', ' . $gdzie . ' — ' . lcfirst($rodzaj(strtr($opis, ['{o} ' => '']), $p)) . '. Nie masz z tym problemu.'];
        }
        if (mt_rand(0, 99) < 50 && $wystepki) {
            [$opis, $gdzie, $co] = array_pop($wystepki);
            $t = $kiedy(3, 50);
            $z[] = [(int) $p['id'], $t, $gdzie, $rodzaj(strtr($opis, ['{o}' => $o]), $p), 1, mt_rand(2, 3)];
            $wiedza[] = [(int) $p['id'], 3, 'Masz na sumieniu ' . $co . ' (' . sl_data_gry($t) . ', ' . $gdzie . '). Jeśli wyjdzie na jaw, masz kłopoty. [UKRYWASZ to — przyznasz się i powiesz wszystko, co wiesz, tylko szantażowany dowodem z monitoringu]'];
        }
    }
    $wlasna = !$db->inTransaction();
    if ($wlasna) $db->beginTransaction();
    try {
        $q = $db->prepare("INSERT INTO npc_zdarzenia (gra, zakres_id, osoba, kiedy_gry, miejsce, opis, nielegalne, trudnosc) VALUES ('sledztwa', ?, ?, ?, ?, ?, ?, ?)");
        foreach ($z as [$os, $t, $gdzie, $opis, $nl, $tr]) $q->execute([$sid, $os, $t, mb_substr($gdzie, 0, 160), mb_substr($opis, 0, 500), $nl, $tr]);
        if (sl_krag_dostepny($db)) {
            $q = $db->prepare("INSERT INTO npc_wiedza (gra, zakres_id, kto, o_kim, temat, chec, tresc, wersje) VALUES ('sledztwa', ?, ?, ?, ?, ?, ?, ?)");
            foreach ($wiedza as [$kto, $chec, $ty]) $q->execute([$sid, $kto, $kto, $chec === 3 ? 'klopoty' : 'gdzie', $chec, mb_substr($ty, 0, 500),
                json_encode([preg_replace('/\s*\[UKRYWASZ.*$/u', '', $ty)], JSON_UNESCAPED_UNICODE)]);
        }
        if ($wlasna) $db->commit();
    } catch (Throwable $e) { if ($wlasna && $db->inTransaction()) $db->rollBack(); throw $e; }
    return true;
}

// Start (poziom 1–3, gdy nic nie trwa) albo sam stan ostatniej analizy. Wyłapane fakty zapisuje w notatniku.
function sl_monitoring(PDO $db, array $s, int $poziom = 0): array
{
    if (!sl_mon_dostepny($db)) throw new SledztwoBlad('Analiza monitoringu nie działa. (Brak migracji 166 / SQL 086.)');
    $sid = (int) $s['id'];
    sl_mon_przygotuj($db, $sid);
    $q = $db->prepare('SELECT * FROM sledztwo_monitoring WHERE sledztwo_id = ? ORDER BY id DESC LIMIT 1');
    $q->execute([$sid]);
    $a = $q->fetch() ?: null;
    $now = time();
    if ($poziom) {
        if (!isset(SLEDZTWO_MONITORING_S[$poziom])) throw new SledztwoBlad('Nieznany rodzaj analizy.');
        if ($a && strtotime($a['koniec_utc'] . ' UTC') > $now) throw new SledztwoBlad('Droid jeszcze analizuje nagrania.');
        $db->prepare('INSERT INTO sledztwo_monitoring (sledztwo_id, poziom, start_utc, koniec_utc) VALUES (?, ?, ?, ?)')
            ->execute([$sid, $poziom, gmdate('Y-m-d H:i:s', $now), gmdate('Y-m-d H:i:s', $now + SLEDZTWO_MONITORING_S[$poziom])]);
        $a = ['id' => (int) $db->lastInsertId(), 'poziom' => $poziom, 'start_utc' => gmdate('Y-m-d H:i:s', $now), 'koniec_utc' => gmdate('Y-m-d H:i:s', $now + SLEDZTWO_MONITORING_S[$poziom])];
    }
    if (!$a) return ['analiza' => null];
    $p = (int) $a['poziom'];
    $start = strtotime($a['start_utc'] . ' UTC');
    $dl = SLEDZTWO_MONITORING_S[$p];
    $uplynelo = max(0, $now - $start);
    $q = $db->prepare("SELECT z.*, p.imie, p.nazwisko FROM npc_zdarzenia z JOIN sledztwo_postacie p ON p.id = z.osoba
        WHERE z.gra = 'sledztwa' AND z.zakres_id = ? AND z.trudnosc <= ? ORDER BY z.trudnosc, CRC32(CONCAT(z.id, '|', ?))");
    $q->execute([$sid, $p, (int) $a['id']]);
    $pula = $q->fetchAll();
    $ile = $uplynelo < SLEDZTWO_MONITORING_PIERWSZY_S ? 0
        : max(1, (int) ceil(count($pula) * min(1, ($uplynelo - SLEDZTWO_MONITORING_PIERWSZY_S) / max(1, $dl - SLEDZTWO_MONITORING_PIERWSZY_S))));
    $raport = []; $nowe = 0;
    // Kamera nie zna imion: osoba, której imienia gracz jeszcze nie zna, jest w raporcie opisana z wyglądu.
    $fig = array_column(sl_figuranci($db, $s), null, 'id');
    foreach (array_slice($pula, 0, $ile) as $e) {
        $f = $fig[(int) $e['osoba']] ?? null;
        $opis = (string) $e['opis'];
        if ($f && !$f['znany']) { $opis = str_replace($f['imie'], $f['opis'], $opis); $opis = mb_strtoupper(mb_substr($opis, 0, 1)) . mb_substr($opis, 1); }
        $tresc = sl_data_gry((int) $e['kiedy_gry']) . ' · ' . $e['miejsce'] . ': ' . $opis . '.';
        $raport[] = ['tresc' => $tresc, 'wystepek' => (bool) $e['nielegalne'], 'anonim' => $f && !$f['znany']];
        if (sl_trop_zapisz($db, $s, ['klucz' => "mon-{$e['osoba']}-{$e['id']}", 'rodzaj' => 'obserwacja', 'tresc' => 'Monitoring: ' . $tresc,
            'zrodlo' => 'Analiza monitoringu obiektu (' . SLEDZTWO_MONITORING_NAZWY[$p] . ')', 'temat' => $e['nielegalne'] ? 'wystepek' : 'monitoring',
            'czas' => (int) $e['kiedy_gry'], 'wiarygodnosc' => 90])) $nowe++;
    }
    return ['analiza' => ['poziom' => $p, 'nazwa' => SLEDZTWO_MONITORING_NAZWY[$p], 'trwa' => $uplynelo < $dl, 'zostalo_s' => max(0, $dl - $uplynelo),
        'pierwszy_za_s' => max(0, SLEDZTWO_MONITORING_PIERWSZY_S - $uplynelo), 'postep' => min(1, $uplynelo / $dl), 'raport' => $raport, 'nowe' => $nowe,
        'wszystkich' => count($pula)]];
}

// Dowód do szantażu: trop z występkiem tej osoby (z monitoringu) w notatniku sprawy.
function sl_mon_dowod(PDO $db, int $sid, int $tropId, int $postacId): ?array
{
    $q = $db->prepare("SELECT id, tresc FROM sledztwo_tropy WHERE id = ? AND sledztwo_id = ? AND temat = 'wystepek' AND klucz LIKE ?");
    $q->execute([$tropId, $sid, "mon-{$postacId}-%"]);
    return $q->fetch() ?: null;
}
